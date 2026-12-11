"""
Announcement workflows. Every function that changes data checks permissions
on the server via `ensure_can_manage`, whatever the UI shows.
"""
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError

from apps.accounts.models import User
from apps.notifications import reminders
from apps.notifications.models import Notification

from .models import Announcement, SavedAnnouncement
from .rules import matches_audience

# Changes to these fields of a published post notify students who saved it.
TRACKED_FIELDS = ("event_at", "location", "registration_deadline")
FIELD_LABELS = {
    "event_at": "event date",
    "location": "location",
    "registration_deadline": "registration deadline",
}


def can_manage(user, announcement) -> bool:
    if not (user and user.is_authenticated):
        return False
    if user.is_admin_role:
        return True
    return user.role == User.Role.STAFF and announcement.created_by_id == user.id


def ensure_can_manage(user, announcement):
    if not can_manage(user, announcement):
        raise PermissionDenied("You can only manage your own announcements.")


def notify_new_publication(announcement, now=None) -> int:
    """
    Fan out "new announcement" notifications to matching students exactly once.
    The conditional UPDATE on publish_notified_at is the guard; dedupe keys are a
    second safety net. Editing or re-publishing never notifies again.
    """
    now = now or timezone.now()
    claimed = Announcement.objects.filter(
        pk=announcement.pk, publish_notified_at__isnull=True
    ).update(publish_notified_at=now)
    if not claimed:
        return 0
    announcement.publish_notified_at = now
    students = User.objects.filter(role=User.Role.STUDENT, is_active=True)
    rows = [
        Notification(
            user=s,
            announcement=announcement,
            type=Notification.Type.NEW_ANNOUNCEMENT,
            title=f"New: {announcement.title}",
            body=f"{announcement.publisher} posted a new {announcement.get_category_display()} announcement.",
            dedupe_key=f"publish:{announcement.pk}:{s.pk}",
        )
        for s in students
        if matches_audience(announcement, s)
    ]
    Notification.objects.bulk_create(rows, ignore_conflicts=True)
    return len(rows)


def notify_savers(announcement, type_, title, body):
    saver_ids = SavedAnnouncement.objects.filter(announcement=announcement).values_list(
        "user_id", flat=True
    )
    Notification.objects.bulk_create(
        [
            Notification(user_id=uid, announcement=announcement, type=type_, title=title, body=body)
            for uid in saver_ids
        ]
    )
    return len(saver_ids)


@transaction.atomic
def publish(announcement, actor, now=None):
    ensure_can_manage(actor, announcement)
    now = now or timezone.now()
    if announcement.status == Announcement.Status.CANCELLED:
        raise ValidationError({"status": "A cancelled announcement cannot be published again."})
    announcement.status = Announcement.Status.PUBLISHED
    if announcement.published_at is None:
        announcement.published_at = now
    announcement.save()
    notify_new_publication(announcement, now)
    reminders.sync_for_announcement(announcement, now)
    return announcement


@transaction.atomic
def archive(announcement, actor, now=None):
    ensure_can_manage(actor, announcement)
    if announcement.status == Announcement.Status.CANCELLED:
        raise ValidationError({"status": "Cancelled announcements stay cancelled."})
    announcement.status = Announcement.Status.ARCHIVED
    announcement.save()
    reminders.cancel_for_announcement(announcement)
    return announcement


@transaction.atomic
def cancel(announcement, actor, now=None):
    ensure_can_manage(actor, announcement)
    now = now or timezone.now()
    if announcement.status == Announcement.Status.CANCELLED:
        return announcement
    was_live = announcement.status == Announcement.Status.PUBLISHED
    announcement.status = Announcement.Status.CANCELLED
    announcement.cancelled_at = now
    announcement.save()
    reminders.cancel_for_announcement(announcement)
    if was_live:
        notify_savers(
            announcement,
            Notification.Type.CANCELLED,
            f"Cancelled: {announcement.title}",
            "This announcement has been cancelled by the publisher.",
        )
    return announcement


@transaction.atomic
def apply_update(announcement, actor, changes: dict, now=None):
    """Apply validated field changes and notify/reschedule as needed."""
    ensure_can_manage(actor, announcement)
    now = now or timezone.now()
    if announcement.status == Announcement.Status.CANCELLED:
        raise ValidationError({"status": "Cancelled announcements cannot be edited."})
    changed = [
        f for f in TRACKED_FIELDS if f in changes and changes[f] != getattr(announcement, f)
    ]
    for field, value in changes.items():
        setattr(announcement, field, value)
    announcement.save()

    if announcement.status == Announcement.Status.PUBLISHED and changed:
        labels = ", ".join(FIELD_LABELS[f] for f in changed)
        notify_savers(
            announcement,
            Notification.Type.UPDATED,
            f"Updated: {announcement.title}",
            f"The {labels} changed. Open the announcement for the latest details.",
        )
    if "registration_deadline" in changed or announcement.status != Announcement.Status.PUBLISHED:
        reminders.sync_for_announcement(announcement, now)
    return announcement


def save_for_user(user, announcement, now=None):
    if not user.is_student:
        raise PermissionDenied("Only students can save announcements.")
    if announcement.status not in (Announcement.Status.PUBLISHED, Announcement.Status.CANCELLED):
        raise ValidationError("This announcement is not available.")
    SavedAnnouncement.objects.get_or_create(user=user, announcement=announcement)
    return reminders.sync_reminder(user, announcement, now)


def unsave_for_user(user, announcement, now=None):
    SavedAnnouncement.objects.filter(user=user, announcement=announcement).delete()
    reminders.sync_reminder(user, announcement, now)
