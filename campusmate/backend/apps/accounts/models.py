from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.db import models


class UserManager(BaseUserManager):
    """Manager for a user model that logs in with email instead of username."""

    use_in_migrations = True

    def _create_user(self, email, password, **extra_fields):
        if not email:
            raise ValueError("An email address is required.")
        email = self.normalize_email(email).lower()
        user = self.model(email=email, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_user(self, email, password=None, **extra_fields):
        extra_fields.setdefault("is_staff", False)
        extra_fields.setdefault("is_superuser", False)
        return self._create_user(email, password, **extra_fields)

    def create_superuser(self, email, password=None, **extra_fields):
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("role", User.Role.ADMIN)

        if extra_fields.get("is_staff") is not True:
            raise ValueError("Superuser must have is_staff=True.")
        if extra_fields.get("is_superuser") is not True:
            raise ValueError("Superuser must have is_superuser=True.")
        return self._create_user(email, password, **extra_fields)


class User(AbstractUser):
    """
    KBU Connect user.

    `role` drives application permissions (student / staff / admin).
    Django's built-in `is_staff` flag only controls access to /admin/.
    """

    class Role(models.TextChoices):
        STUDENT = "student", "Student"
        STAFF = "staff", "Staff"
        ADMIN = "admin", "Admin"

    username = None
    email = models.EmailField("email address", unique=True)
    role = models.CharField(
        max_length=20, choices=Role.choices, default=Role.STUDENT, db_index=True
    )
    microsoft_tenant_id = models.UUIDField(null=True, blank=True, editable=False)
    microsoft_object_id = models.UUIDField(null=True, blank=True, unique=True, editable=False)
    student_id = models.CharField(max_length=20, blank=True)
    # Student profile. Codes come from apps.core.catalog (sample values).
    faculty = models.CharField(max_length=60, blank=True)
    department = models.CharField(max_length=120, blank=True)
    year_of_study = models.PositiveSmallIntegerField(null=True, blank=True)
    followed_categories = models.JSONField(default=list, blank=True)
    email_reminders = models.BooleanField(default=True)
    # Staff: the office shown as "publisher" on announcements.
    office = models.CharField(max_length=120, blank=True)

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["first_name", "last_name"]

    objects = UserManager()

    class Meta:
        ordering = ["email"]

    def __str__(self) -> str:
        return self.email

    @property
    def is_student(self) -> bool:
        return self.role == self.Role.STUDENT

    @property
    def is_admin_role(self) -> bool:
        return self.role == self.Role.ADMIN

    @property
    def is_staff_role(self) -> bool:
        """Staff or admin: may publish announcements and work the inquiry queue."""
        return self.role in (self.Role.STAFF, self.Role.ADMIN)

    @property
    def display_name(self) -> str:
        full_name = self.get_full_name().strip()
        if full_name:
            return full_name
        local_part = self.email.split("@")[0]
        return local_part.replace(".", " ").replace("_", " ").replace("-", " ").title()
