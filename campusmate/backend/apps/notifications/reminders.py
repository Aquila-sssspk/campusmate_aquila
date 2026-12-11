"""
Deadline reminder scheduling and processing.

Rules
- One email reminder, 24 hours before registration closes, for a student who has
  saved the announcement AND has email reminders enabled.
- If the student saves within the final 24 hours, no late reminder is scheduled
  (the UI shows "Closing soon" immediately instead).
- A deadline change reschedules the pending reminder.
- Unsave, cancellation, unpublishing or disabling email reminders cancel it.
- Jobs are durable rows; processing claims each row atomically and the outbox has
  a one-to-one link to the job, so the same reminder is never sent twice.
"""
import logging
from datetime import timedelta

from django.conf import settings
from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.announcements.models import Announcement, SavedAnnouncement
from apps.core.timefmt import format_bangkok

from . import email as email_adapter
from .models import ReminderJob

logger = logging.getLogger(__name__)

REMINDER_LEAD = timedelta(hours=24)
STALE_LOCK = timedelta(minutes=15)
MAX_ATTEMPTS = 3
KIND = ReminderJob.KIND_DEADLINE_24H


def compute_due_at(deadline, now):
    """Return when the reminder should go out, or None if it is too late to schedule."""
    if deadline is None:
        return None
    due = deadline - REMINDER_LEAD
    if due <= now:
        return None
    return due


def _eligible(user, announcement, now) -> bool:
    return (
        user.is_student
        and user.email_reminders
        and announcement.status == Announcement.Status.PUBLISHED
        and announcement.registration_deadline is not None
        and announcement.registration_deadline > now
        and SavedAnnouncement.objects.filter(user=user, announcement=announcement).exists()
    )


def _cancel(qs):
    return qs.filter(status=ReminderJob.Status.PENDING).update(
        status=ReminderJob.Status.CANCELLED, updated_at=timezone.now()
    )


def sync_reminder(user, announcement, now=None):
    """
    Bring the reminder for (user, announcement) in line with the current state.
    Returns the pending job, or None if no reminder is (or should be) pending.
    """
    now = now or timezone.now()
    jobs = ReminderJob.objects.filter(user=user, announcement=announcement, kind=KIND)
    due = compute_due_at(announcement.registration_deadline, now)

    if not _eligible(user, announcement, now) or due is None:
        _cancel(jobs)
        return None

    deadline = announcement.registration_deadline
    job = jobs.first()
    if job is None:
        try:
            with transaction.atomic():
                return ReminderJob.objects.create(
                    user=user, announcement=announcement, kind=KIND, due_at=due, deadline_at=deadline
                )
        except IntegrityError:  # created concurrently
            job = jobs.first()

    if job.status == ReminderJob.Status.PROCESSING:
        return job  # the worker owns it right now; it re-validates before sending
    if job.status == ReminderJob.Status.SENT and job.deadline_at == deadline:
        return None  # already reminded for this exact deadline: never send twice

    job.status = ReminderJob.Status.PENDING
    job.due_at = due
    job.deadline_at = deadline
    job.attempts = 0
    job.last_error = ""
    job.locked_at = None
    job.sent_at = None
    job.save()
    return job


def sync_for_announcement(announcement, now=None):
    """Reschedule/cancel reminders for every student who saved the announcement."""
    now = now or timezone.now()
    saves = SavedAnnouncement.objects.filter(announcement=announcement).select_related("user")
    saved_user_ids = set()
    for save in saves:
        saved_user_ids.add(save.user_id)
        sync_reminder(save.user, announcement, now)
    # Jobs left behind by students who no longer have it saved
    _cancel(
        ReminderJob.objects.filter(announcement=announcement).exclude(user_id__in=saved_user_ids)
    )


def sync_for_user(user, now=None):
    """Used when a student toggles email reminders."""
    now = now or timezone.now()
    if not user.email_reminders:
        _cancel(ReminderJob.objects.filter(user=user))
        return
    saves = SavedAnnouncement.objects.filter(user=user).select_related("announcement")
    for save in saves:
        sync_reminder(user, save.announcement, now)


def cancel_for_announcement(announcement):
    return _cancel(ReminderJob.objects.filter(announcement=announcement))


def _reminder_email(job):
    a = job.announcement
    link = f"{settings.FRONTEND_URL}/announcements/{a.id}"
    subject = f"Registration closes in 24 hours: {a.title}"
    lines = [
        f"Hi {job.user.display_name},",
        "",
        f'Registration for "{a.title}" closes on {format_bangkok(a.registration_deadline)} '
        "(Asia/Bangkok time).",
    ]
    if a.event_at:
        lines.append(f"Event date: {format_bangkok(a.event_at)}")
    if a.location:
        lines.append(f"Location: {a.location}")
    lines += [
        "",
        f"View the announcement: {link}",
        "",
        "You are receiving this because you saved this announcement in KBU Connect and "
        "turned on email reminders. You can turn them off in your profile.",
    ]
    return subject, "\n".join(lines)


def _claim(job_id, now) -> bool:
    return (
        ReminderJob.objects.filter(pk=job_id, status=ReminderJob.Status.PENDING)
        .update(status=ReminderJob.Status.PROCESSING, locked_at=now, updated_at=now)
        == 1
    )


def process_due_reminders(now=None, limit=200) -> dict:
    """
    Send every reminder that is due. Safe to run repeatedly and concurrently:
    a job is claimed with a conditional UPDATE, so only one worker sends it.
    """
    now = now or timezone.now()
    stats = {"sent": 0, "skipped": 0, "failed": 0, "requeued": 0}

    # Recover jobs from a worker that crashed mid-run.
    stats["requeued"] = ReminderJob.objects.filter(
        status=ReminderJob.Status.PROCESSING, locked_at__lt=now - STALE_LOCK
    ).update(status=ReminderJob.Status.PENDING, locked_at=None)

    due_ids = list(
        ReminderJob.objects.filter(status=ReminderJob.Status.PENDING, due_at__lte=now)
        .order_by("due_at")
        .values_list("id", flat=True)[:limit]
    )
    for job_id in due_ids:
        if not _claim(job_id, now):
            continue  # another worker took it
        job = ReminderJob.objects.select_related("user", "announcement").get(pk=job_id)
        a = job.announcement
        still_valid = (
            _eligible(job.user, a, now) and a.registration_deadline == job.deadline_at
        )
        if not still_valid:
            job.status = ReminderJob.Status.CANCELLED
            job.locked_at = None
            job.save(update_fields=["status", "locked_at", "updated_at"])
            stats["skipped"] += 1
            continue

        subject, body = _reminder_email(job)
        try:
            transport = email_adapter.deliver(job.user.email, subject, body)
        except Exception as exc:  # noqa: BLE001 - SMTP errors vary
            job.attempts += 1
            job.last_error = str(exc)[:1000]
            job.locked_at = None
            job.status = (
                ReminderJob.Status.FAILED
                if job.attempts >= MAX_ATTEMPTS
                else ReminderJob.Status.PENDING
            )
            job.save()
            logger.warning("Reminder %s failed: %s", job.id, exc)
            stats["failed"] += 1
            continue

        with transaction.atomic():
            email_adapter.record(job.user.email, subject, body, transport, reminder_job=job)
            job.status = ReminderJob.Status.SENT
            job.sent_at = now
            job.locked_at = None
            job.attempts += 1
            job.save()
        stats["sent"] += 1
    return stats
