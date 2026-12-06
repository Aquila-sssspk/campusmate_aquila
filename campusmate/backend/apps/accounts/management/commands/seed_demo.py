"""
Load demo users, announcements and inquiries.

    python manage.py seed_demo           # create demo data (idempotent)
    python manage.py seed_demo --reset   # wipe announcements/inquiries first
"""
from datetime import date

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import User
from apps.announcements.models import Announcement
from apps.inquiries.models import Inquiry

DEMO_PASSWORD_STUDENT = "Student@1234"
DEMO_PASSWORD_STAFF = "Admin@1234"

ANNOUNCEMENTS = [
    {
        "title": "Semester 2 Registration is Now Open",
        "category": Announcement.Category.REGISTRATION,
        "publish_date": date(2026, 12, 1),
        "department": "Academic Office",
        "content": (
            "Dear Students,\n\nRegistration for Semester 2 is now officially open. "
            "Please log in to the university registration system and complete your "
            "registration before the deadline.\n\nPlease contact the Academic Office "
            "if you need assistance."
        ),
    },
    {
        "title": "Final Examination Schedule",
        "category": Announcement.Category.EXAMINATION,
        "publish_date": date(2026, 12, 3),
        "department": "Examination Office",
        "content": (
            "The final examination schedule is now available.\n\nStudents are advised "
            "to check their examination dates, classroom assignments, and examination "
            "requirements carefully.\n\nPlease arrive at the examination room early."
        ),
    },
    {
        "title": "University Campus Activity Day",
        "category": Announcement.Category.EVENTS,
        "publish_date": date(2026, 12, 4),
        "department": "Student Affairs",
        "content": (
            "Join us for our annual University Campus Activity Day.\n\nStudents can "
            "participate in different activities, meet new friends, and enjoy the "
            "campus community."
        ),
    },
    {
        "title": "Academic Advising Information",
        "category": Announcement.Category.ACADEMIC,
        "publish_date": date(2026, 12, 5),
        "department": "Academic Office",
        "audience": Announcement.Audience.UNDERGRADUATE,
        "content": (
            "Students who need academic guidance can contact their academic advisors."
            "\n\nPlease prepare your student information and questions before the "
            "advising session."
        ),
    },
]


class Command(BaseCommand):
    help = "Seed the database with CampusMate demo data."

    def add_arguments(self, parser):
        parser.add_argument(
            "--reset",
            action="store_true",
            help="Delete existing announcements and inquiries before seeding.",
        )

    @transaction.atomic
    def handle(self, *args, **options):
        if options["reset"]:
            Inquiry.objects.all().delete()
            Announcement.objects.all().delete()
            self.stdout.write(self.style.WARNING("Existing announcements and inquiries removed."))

        student = self._user(
            email="student@university.ac.th",
            password=DEMO_PASSWORD_STUDENT,
            first_name="Student",
            last_name="User",
            role=User.Role.STUDENT,
            student_id="6600001",
        )
        staff = self._user(
            email="admin@university.ac.th",
            password=DEMO_PASSWORD_STAFF,
            first_name="Admin",
            last_name="User",
            role=User.Role.STAFF,
            department="University Administration",
            is_staff=True,
            is_superuser=True,
        )

        created = {}
        for data in ANNOUNCEMENTS:
            announcement, _ = Announcement.objects.get_or_create(
                title=data["title"],
                defaults={**data, "status": Announcement.Status.PUBLISHED, "created_by": staff},
            )
            created[announcement.category] = announcement

        if not Inquiry.objects.filter(student=student).exists():
            Inquiry.objects.create(
                student=student,
                announcement=created.get(Announcement.Category.REGISTRATION),
                subject="Registration deadline",
                message="When is the last day to complete semester registration?",
            )
            Inquiry.objects.create(
                student=student,
                announcement=created.get(Announcement.Category.EXAMINATION),
                subject="Examination classroom",
                message="Where can I find my examination classroom?",
                status=Inquiry.Status.PENDING,
                response="The examination office is checking the classroom allocation.",
                responded_by=staff,
                responded_at=timezone.now(),
            )
            Inquiry.objects.create(
                student=student,
                announcement=created.get(Announcement.Category.EVENTS),
                subject="Activity registration",
                message="Do I need to register before attending the activity?",
                status=Inquiry.Status.RESOLVED,
                response="No advance registration is required. You can attend directly.",
                responded_by=staff,
                responded_at=timezone.now(),
            )

        self.stdout.write(self.style.SUCCESS("Demo data ready."))
        self.stdout.write(f"  Student login: student@university.ac.th / {DEMO_PASSWORD_STUDENT}")
        self.stdout.write(f"  Staff login:   admin@university.ac.th / {DEMO_PASSWORD_STAFF}")

    @staticmethod
    def _user(email, password, **fields):
        user, created = User.objects.get_or_create(email=email, defaults=fields)
        if created:
            user.set_password(password)
            user.save()
        return user
