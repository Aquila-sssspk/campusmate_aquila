from datetime import timedelta

from django.test import TestCase
from django.utils import timezone

from apps.accounts.models import User
from apps.announcements import services
from apps.announcements.models import Announcement
from apps.notifications import reminders
from apps.notifications.models import EmailOutbox, Notification, ReminderJob


class ReminderTests(TestCase):
    def setUp(self):
        self.now = timezone.now()
        self.student = User.objects.create_user(email="s@x.test", password="x")
        self.staff = User.objects.create_user(email="st@x.test", password="x", role=User.Role.STAFF)
        self.a = Announcement.objects.create(
            title="Trip", description="x", created_by=self.staff, status="published",
            published_at=self.now, registration_deadline=self.now + timedelta(days=3),
            event_at=self.now + timedelta(days=5), location="Hall A",
        )

    def job(self):
        return ReminderJob.objects.get(user=self.student, announcement=self.a)

    def test_compute_due_at(self):
        d = self.now + timedelta(days=2)
        self.assertEqual(reminders.compute_due_at(d, self.now), d - timedelta(hours=24))
        self.assertIsNone(reminders.compute_due_at(self.now + timedelta(hours=24), self.now))
        self.assertIsNone(reminders.compute_due_at(self.now + timedelta(hours=5), self.now))
        self.assertIsNone(reminders.compute_due_at(None, self.now))

    def test_save_schedules_reminder_24h_before(self):
        services.save_for_user(self.student, self.a, self.now)
        job = self.job()
        self.assertEqual(job.status, "pending")
        self.assertEqual(job.due_at, self.a.registration_deadline - timedelta(hours=24))

    def test_save_within_final_24h_schedules_nothing(self):
        self.a.registration_deadline = self.now + timedelta(hours=10)
        self.a.save()
        self.assertIsNone(services.save_for_user(self.student, self.a, self.now))
        self.assertFalse(ReminderJob.objects.filter(status="pending").exists())

    def test_save_without_deadline_saves_but_no_reminder(self):
        self.a.registration_deadline = None
        self.a.save()
        services.save_for_user(self.student, self.a, self.now)
        self.assertTrue(self.a.saves.filter(user=self.student).exists())
        self.assertFalse(ReminderJob.objects.exists())

    def test_no_reminder_when_email_reminders_disabled(self):
        self.student.email_reminders = False
        self.student.save()
        services.save_for_user(self.student, self.a, self.now)
        self.assertFalse(ReminderJob.objects.filter(status="pending").exists())

    def test_deadline_change_reschedules(self):
        services.save_for_user(self.student, self.a, self.now)
        new_deadline = self.now + timedelta(days=6)
        services.apply_update(self.a, self.staff, {"registration_deadline": new_deadline}, self.now)
        job = self.job()
        self.assertEqual(job.status, "pending")
        self.assertEqual(job.deadline_at, new_deadline)
        self.assertEqual(job.due_at, new_deadline - timedelta(hours=24))
        # Savers are told about the change
        self.assertTrue(Notification.objects.filter(user=self.student, type="updated").exists())

    def test_deadline_moved_into_final_24h_cancels(self):
        services.save_for_user(self.student, self.a, self.now)
        services.apply_update(self.a, self.staff,
                              {"registration_deadline": self.now + timedelta(hours=3)}, self.now)
        self.assertEqual(self.job().status, "cancelled")

    def test_unsave_cancels(self):
        services.save_for_user(self.student, self.a, self.now)
        services.unsave_for_user(self.student, self.a, self.now)
        self.assertEqual(self.job().status, "cancelled")

    def test_cancellation_cancels_and_notifies(self):
        services.save_for_user(self.student, self.a, self.now)
        services.cancel(self.a, self.staff, self.now)
        self.assertEqual(self.job().status, "cancelled")
        self.assertTrue(Notification.objects.filter(user=self.student, type="cancelled").exists())

    def test_disabling_email_reminders_cancels(self):
        services.save_for_user(self.student, self.a, self.now)
        self.student.email_reminders = False
        self.student.save()
        reminders.sync_for_user(self.student, self.now)
        self.assertEqual(self.job().status, "cancelled")

    def test_location_change_notifies_savers_without_touching_reminder(self):
        services.save_for_user(self.student, self.a, self.now)
        due = self.job().due_at
        services.apply_update(self.a, self.staff, {"location": "Hall B"}, self.now)
        self.assertEqual(self.job().due_at, due)
        n = Notification.objects.get(user=self.student, type="updated")
        self.assertIn("location", n.body)

    def test_worker_sends_once_and_is_idempotent(self):
        services.save_for_user(self.student, self.a, self.now)
        due = self.job().due_at
        self.assertEqual(reminders.process_due_reminders(due - timedelta(minutes=1))["sent"], 0)
        self.assertEqual(reminders.process_due_reminders(due)["sent"], 1)
        self.assertEqual(reminders.process_due_reminders(due + timedelta(minutes=5))["sent"], 0)
        self.assertEqual(EmailOutbox.objects.count(), 1)
        mail = EmailOutbox.objects.get()
        self.assertEqual(mail.transport, "dev-outbox")
        self.assertEqual(mail.to, self.student.email)
        # Re-saving or re-syncing for the same deadline never re-sends.
        reminders.sync_reminder(self.student, self.a, due + timedelta(minutes=6))
        self.assertEqual(reminders.process_due_reminders(due + timedelta(minutes=7))["sent"], 0)
        self.assertEqual(EmailOutbox.objects.count(), 1)

    def test_claimed_job_cannot_be_sent_twice(self):
        services.save_for_user(self.student, self.a, self.now)
        job = self.job()
        self.assertTrue(reminders._claim(job.id, self.now))
        self.assertFalse(reminders._claim(job.id, self.now))

    def test_worker_skips_job_invalidated_after_scheduling(self):
        services.save_for_user(self.student, self.a, self.now)
        due = self.job().due_at
        # Simulate stale state: student unsaved without the job being cancelled.
        self.a.saves.all().delete()
        stats = reminders.process_due_reminders(due)
        self.assertEqual(stats["sent"], 0)
        self.assertEqual(self.job().status, "cancelled")
        self.assertEqual(EmailOutbox.objects.count(), 0)


class CronEndpointTests(TestCase):
    URL = "/api/cron/reminders/"

    def test_disabled_without_secret(self):
        with self.settings(CRON_SECRET=""):
            self.assertEqual(self.client.get(self.URL).status_code, 403)

    def test_requires_matching_bearer_secret(self):
        with self.settings(CRON_SECRET="s3cret"):
            self.assertEqual(self.client.get(self.URL, HTTP_AUTHORIZATION="Bearer nope").status_code, 403)
            r = self.client.get(self.URL, HTTP_AUTHORIZATION="Bearer s3cret")
            self.assertEqual(r.status_code, 200)
            self.assertIn("sent", r.json())
