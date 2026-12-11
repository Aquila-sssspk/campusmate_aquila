from django.conf import settings
from django.db import models


class Notification(models.Model):
    class Type(models.TextChoices):
        NEW_ANNOUNCEMENT = "new", "New announcement"
        UPDATED = "updated", "Announcement updated"
        CANCELLED = "cancelled", "Announcement cancelled"
        NOTICE = "notice", "Private notice"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notifications"
    )
    announcement = models.ForeignKey(
        "announcements.Announcement",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="notifications",
    )
    type = models.CharField(max_length=20, choices=Type.choices)
    title = models.CharField(max_length=200)
    body = models.TextField(blank=True)
    # Optional idempotency key, e.g. "publish:<announcement>:<user>".
    dedupe_key = models.CharField(max_length=120, null=True, blank=True, unique=True)
    read_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [
            models.Index(fields=["user", "read_at"]),
            models.Index(fields=["user", "created_at"]),
        ]


class ReminderJob(models.Model):
    """
    Durable record for the single "registration closes in 24 hours" email.

    One row per (student, announcement, kind). `deadline_at` is the deadline the
    reminder was scheduled for; a SENT row is never re-sent for the same deadline.
    """

    KIND_DEADLINE_24H = "deadline_24h"

    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        PROCESSING = "processing", "Processing"
        SENT = "sent", "Sent"
        CANCELLED = "cancelled", "Cancelled"
        FAILED = "failed", "Failed"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="reminder_jobs"
    )
    announcement = models.ForeignKey(
        "announcements.Announcement", on_delete=models.CASCADE, related_name="reminder_jobs"
    )
    kind = models.CharField(max_length=30, default=KIND_DEADLINE_24H)
    status = models.CharField(
        max_length=20, choices=Status.choices, default=Status.PENDING, db_index=True
    )
    due_at = models.DateTimeField()
    deadline_at = models.DateTimeField()
    attempts = models.PositiveSmallIntegerField(default=0)
    locked_at = models.DateTimeField(null=True, blank=True)
    sent_at = models.DateTimeField(null=True, blank=True)
    last_error = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["user", "announcement", "kind"], name="unique_reminder_per_kind"
            )
        ]
        indexes = [models.Index(fields=["status", "due_at"])]


class EmailOutbox(models.Model):
    """
    Every email the app sends is recorded here.
    transport="dev-outbox" means it was NOT delivered anywhere (local development);
    transport="smtp" means it was handed to the configured SMTP server.
    """

    to = models.EmailField()
    subject = models.CharField(max_length=255)
    body = models.TextField()
    transport = models.CharField(max_length=20)
    reminder_job = models.OneToOneField(
        ReminderJob, on_delete=models.SET_NULL, null=True, blank=True, related_name="email"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [models.Index(fields=["to", "created_at"])]
