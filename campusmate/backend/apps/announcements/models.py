from django.conf import settings
from django.db import models
from django.utils import timezone

from apps.core.catalog import CATEGORIES
from apps.core.models import TimeStampedModel


class AnnouncementQuerySet(models.QuerySet):
    def student_visible(self):
        """What students may browse: published posts, plus cancelled ones so the
        cancellation stays visible. Drafts and archived posts are never shown."""
        now = timezone.now()
        return self.filter(
            status__in=[Announcement.Status.PUBLISHED, Announcement.Status.CANCELLED],
            published_at__isnull=False,
            published_at__lte=now,
            removed_at__isnull=True,
        ).filter(models.Q(expires_at__isnull=True) | models.Q(expires_at__gt=now))

    def visible_to(self, user):
        """Admins see everything; staff see student-visible posts plus their own;
        students see student-visible posts only."""
        if getattr(user, "is_admin_role", False):
            return self
        if getattr(user, "is_staff_role", False):
            return self.filter(
                models.Q(pk__in=self.student_visible().values("pk")) | models.Q(created_by=user)
            )
        return self.student_visible()

    def managed_by(self, user):
        if getattr(user, "is_admin_role", False):
            return self
        if getattr(user, "is_staff_role", False):
            return self.filter(created_by=user)
        return self.none()


class Announcement(TimeStampedModel):
    Category = models.TextChoices("Category", [(v.upper(), (v, label)) for v, label in CATEGORIES])

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        PUBLISHED = "published", "Published"
        ARCHIVED = "archived", "Archived"
        CANCELLED = "cancelled", "Cancelled"

    title = models.CharField(max_length=200)
    description = models.TextField()
    category = models.CharField(
        max_length=20, choices=Category.choices, default="general", db_index=True
    )
    status = models.CharField(
        max_length=20, choices=Status.choices, default=Status.DRAFT, db_index=True
    )

    class Relevance(models.TextChoices):
        URGENT = "urgent", "Urgent"
        IMPORTANT = "important", "Important"
        NECESSARY = "necessary", "Necessary"
        OPTIONAL = "optional", "Optional (FYI)"

    relevance = models.CharField(
        max_length=20, choices=Relevance.choices, default=Relevance.NECESSARY, db_index=True
    )
    # Audience. audience_all=True targets every student. Otherwise each non-empty
    # list restricts (OR within a list, AND across lists); empty lists don't restrict.
    audience_all = models.BooleanField(default=True)
    audience_faculties = models.JSONField(default=list, blank=True)
    audience_departments = models.JSONField(default=list, blank=True)
    audience_years = models.JSONField(default=list, blank=True)

    # Optional event details. Event date and registration deadline are separate.
    event_at = models.DateTimeField(null=True, blank=True)
    location = models.CharField(max_length=200, blank=True)
    registration_deadline = models.DateTimeField(null=True, blank=True, db_index=True)
    action_label = models.CharField(max_length=40, blank=True)
    action_url = models.URLField(max_length=500, blank=True)

    # In-app registration form built by staff. Each field:
    # {"key": "phone", "label": "Phone number", "type": "tel", "required": true, "options": []}
    registration_enabled = models.BooleanField(default=False)
    registration_fields = models.JSONField(default=list, blank=True)
    # Optional seat limit, enforced when students register in the app.
    seat_limit = models.PositiveIntegerField(null=True, blank=True)
    # Shown only to students AFTER they register (e.g. LINE group link / QR code).
    after_registration_message = models.TextField(blank=True)
    after_registration_link = models.URLField(max_length=500, blank=True)

    # Pinned posts stay at the top of student feeds; expired posts are hidden from students.
    pinned = models.BooleanField(default=False, db_index=True)
    expires_at = models.DateTimeField(null=True, blank=True)
    # Moderation: an admin can remove a post (hidden from students) and restore it.
    removed_at = models.DateTimeField(null=True, blank=True)
    removal_reason = models.TextField(blank=True)
    removed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )

    publisher_name = models.CharField(
        max_length=120, blank=True, help_text="Office shown as the publisher."
    )
    is_demo = models.BooleanField(default=False)
    published_at = models.DateTimeField(null=True, blank=True)
    # Set exactly once, atomically, when "new announcement" notifications go out.
    publish_notified_at = models.DateTimeField(null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="announcements",
    )

    objects = AnnouncementQuerySet.as_manager()

    class Meta:
        ordering = ["-published_at", "-created_at"]
        indexes = [
            models.Index(fields=["status", "published_at"]),
            models.Index(fields=["created_by", "status"]),
        ]

    def __str__(self) -> str:
        return self.title

    @property
    def is_published(self) -> bool:
        return self.status == self.Status.PUBLISHED

    @property
    def is_cancelled(self) -> bool:
        return self.status == self.Status.CANCELLED

    @property
    def publisher(self) -> str:
        if self.publisher_name:
            return self.publisher_name
        if self.created_by:
            return self.created_by.office or self.created_by.display_name
        return "University staff"


class SavedAnnouncement(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="saves")
    announcement = models.ForeignKey(Announcement, on_delete=models.CASCADE, related_name="saves")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user", "announcement"], name="unique_save_per_user")
        ]
        ordering = ["-created_at"]


class AnnouncementView(models.Model):
    """One row per (student, announcement): counts unique authenticated viewers."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    announcement = models.ForeignKey(Announcement, on_delete=models.CASCADE, related_name="views")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user", "announcement"], name="unique_view_per_user")
        ]


class ActionClick(models.Model):
    """A click on the external action link. NOT a completed registration."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    announcement = models.ForeignKey(Announcement, on_delete=models.CASCADE, related_name="clicks")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [models.Index(fields=["announcement", "created_at"])]


class AnnouncementPoster(models.Model):
    """Poster image stored in the database (max 2 MB), so no external storage is needed."""

    announcement = models.OneToOneField(
        Announcement, on_delete=models.CASCADE, related_name="poster", primary_key=True
    )
    data = models.BinaryField()
    content_type = models.CharField(max_length=40)
    updated_at = models.DateTimeField(auto_now=True)


class RegistrationResponse(models.Model):
    """A student's answers to an announcement's in-app registration form."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="registrations")
    announcement = models.ForeignKey(Announcement, on_delete=models.CASCADE, related_name="registrations")
    answers = models.JSONField(default=dict)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user", "announcement"], name="unique_registration_per_user")
        ]
        ordering = ["created_at"]


class AfterRegistrationImage(models.Model):
    """Image shown only to registered students (e.g. a LINE group QR code)."""

    announcement = models.OneToOneField(
        Announcement, on_delete=models.CASCADE, related_name="after_registration_image", primary_key=True
    )
    data = models.BinaryField()
    content_type = models.CharField(max_length=40)
    updated_at = models.DateTimeField(auto_now=True)


class Report(models.Model):
    """A student flags an announcement for admin review."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="reports")
    announcement = models.ForeignKey(Announcement, on_delete=models.CASCADE, related_name="reports")
    reason = models.CharField(max_length=500)
    resolved_at = models.DateTimeField(null=True, blank=True)
    resolution = models.CharField(max_length=20, blank=True)  # removed | dismissed
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user", "announcement"], name="unique_report_per_user")
        ]
        ordering = ["-created_at"]
