from django.conf import settings
from django.db import models
from django.utils import timezone

from apps.core.models import TimeStampedModel


class Inquiry(TimeStampedModel):
    class Status(models.TextChoices):
        OPEN = "open", "Open"
        PENDING = "pending", "Pending"
        RESOLVED = "resolved", "Resolved"

    student = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="inquiries",
    )
    announcement = models.ForeignKey(
        "announcements.Announcement",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="inquiries",
    )
    subject = models.CharField(max_length=200)
    message = models.TextField()
    status = models.CharField(
        max_length=20, choices=Status.choices, default=Status.OPEN, db_index=True
    )
    response = models.TextField(blank=True)
    responded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="inquiry_responses",
    )
    responded_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name_plural = "inquiries"
        indexes = [models.Index(fields=["student", "status"])]

    def __str__(self) -> str:
        return f"{self.reference} - {self.subject}"

    @property
    def reference(self) -> str:
        return f"INQ-{self.pk:05d}" if self.pk else "INQ-NEW"

    def record_response(self, *, staff_user, response: str, status: str) -> None:
        """Apply a staff reply and persist it."""
        self.response = response
        self.status = status
        self.responded_by = staff_user
        self.responded_at = timezone.now()
        self.save(update_fields=["response", "status", "responded_by", "responded_at", "updated_at"])
