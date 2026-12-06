from django.conf import settings
from django.db import models
from django.utils import timezone

from apps.core.models import TimeStampedModel


class AnnouncementQuerySet(models.QuerySet):
    def published(self):
        return self.filter(
            status=Announcement.Status.PUBLISHED,
            publish_date__lte=timezone.localdate(),
        )

    def visible_to(self, user):
        """Staff see everything; students see published, non-staff-only notices."""
        if getattr(user, "is_staff_role", False):
            return self
        return self.published().exclude(audience=Announcement.Audience.STAFF_ONLY)


class Announcement(TimeStampedModel):
    class Category(models.TextChoices):
        ACADEMIC = "academic", "Academic"
        REGISTRATION = "registration", "Registration"
        EXAMINATION = "examination", "Examination"
        EVENTS = "events", "Events"
        GENERAL = "general", "General"

    class Audience(models.TextChoices):
        ALL_STUDENTS = "all", "All Students"
        UNDERGRADUATE = "undergraduate", "Undergraduate Students"
        POSTGRADUATE = "postgraduate", "Postgraduate Students"
        STAFF_ONLY = "staff", "Staff Only"

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        PUBLISHED = "published", "Published"

    title = models.CharField(max_length=200)
    category = models.CharField(
        max_length=20, choices=Category.choices, default=Category.GENERAL, db_index=True
    )
    audience = models.CharField(
        max_length=20, choices=Audience.choices, default=Audience.ALL_STUDENTS
    )
    department = models.CharField(max_length=120, default="University Administration")
    content = models.TextField()
    status = models.CharField(
        max_length=20, choices=Status.choices, default=Status.DRAFT, db_index=True
    )
    publish_date = models.DateField(default=timezone.localdate)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="announcements",
    )

    objects = AnnouncementQuerySet.as_manager()

    class Meta:
        ordering = ["-publish_date", "-created_at"]
        indexes = [models.Index(fields=["status", "publish_date"])]

    def __str__(self) -> str:
        return self.title

    @property
    def is_published(self) -> bool:
        return self.status == self.Status.PUBLISHED
