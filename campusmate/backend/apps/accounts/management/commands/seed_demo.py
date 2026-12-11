"""
Load KBU Connect demo users and announcements.

    python manage.py seed_demo           # create demo data (idempotent for users)
    python manage.py seed_demo --reset   # wipe announcements, notifications, reminders first

Dates are relative to the moment you run the seed, so the demo always contains
upcoming, closing-soon, closed, draft, archived and cancelled examples.
All content is DEMO content, not official Kasem Bundit University information.
"""
from datetime import timedelta

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import User
from apps.announcements import services
from apps.announcements.models import Announcement
from apps.inquiries.models import Inquiry
from apps.notifications.models import EmailOutbox, Notification, ReminderJob

DEMO_NOTE = "\n\n(Demo content for the KBU Connect prototype. Not an official KBU announcement.)"

USERS = [
    dict(email="student@kbuconnect.test", password="Student@1234", first_name="Ploy",
         last_name="Demo", role=User.Role.STUDENT, student_id="DEMO-6501",
         faculty="sample-it", department="sample-software", year_of_study=2,
         followed_categories=["trips", "clubs"]),
    dict(email="student2@kbuconnect.test", password="Student@1234", first_name="Arun",
         last_name="Demo", role=User.Role.STUDENT, student_id="DEMO-6602",
         faculty="sample-business", department="sample-marketing", year_of_study=1,
         followed_categories=["scholarships", "sports"]),
    dict(email="staff@kbuconnect.test", password="Staff@1234", first_name="Nok",
         last_name="Staff", role=User.Role.STAFF, office="Sample Student Affairs Office"),
    dict(email="staff2@kbuconnect.test", password="Staff@1234", first_name="Somchai",
         last_name="Staff", role=User.Role.STAFF, office="Sample Academic Office"),
    dict(email="intl.office@kbuconnect.test", password="Staff@1234", first_name="International",
         last_name="Office (demo)", role=User.Role.STAFF, office="International Office"),
    dict(email="intl.dept@kbuconnect.test", password="Staff@1234", first_name="International",
         last_name="Department (demo)", role=User.Role.STAFF, office="International Department"),
    dict(email="admin@kbuconnect.test", password="Admin@1234", first_name="Admin",
         last_name="Demo", role=User.Role.ADMIN, office="Sample Communications Office",
         is_staff=True, is_superuser=True),
]


SAMPLE_FAQS = [
    ("How do I register for an activity or trip?",
     "Open the announcement and tap Register. If the post has an in-app form, fill it in on the same page; "
     "otherwise the button opens the organiser's link. Save the post to get a reminder 24 hours before "
     "registration closes. (Sample answer)", "sign up, join, enrol, enroll, register", "general"),
    ("Why don't I see an announcement my friend can see?",
     "\"For you\" only shows posts targeted at your faculty, department and year. Check \"All "
     "announcements\", and make sure your profile is complete. (Sample answer)", "missing, feed, for you, profile", "general"),
    ("How do I turn email reminders on or off?",
     "Go to Profile and use the Reminders switch. Turning it off cancels any pending reminder emails. (Sample answer)",
     "email, reminder, notification, deadline", "general"),
    ("Where can I find scholarship information?",
     "Filter the feed by the Scholarships category and follow it in your profile so new scholarships appear first. "
     "(Sample answer, not official KBU scholarship information.)", "money, funding, tuition, grant", "scholarships"),
    ("I got a private notice. Who can see it?",
     "Only you, the office that sent it and app administrators. Mark it as done when you have completed "
     "the requested action. (Sample answer)", "private, notice, document, office", "general"),
]


def announcements(now):
    d = lambda **kw: now + timedelta(**kw)  # noqa: E731
    return [
        dict(author="staff@kbuconnect.test", status="published", category="trips",
             title="Study trip: Smart Factory visit in Chonburi",
             description="Join a one-day study trip to a smart manufacturing plant. "
                         "Transport and lunch are provided. Seats are limited to 40 students.",
             audience_all=False, audience_faculties=["sample-it", "sample-engineering"],
             audience_years=[2, 3], event_at=d(days=10), location="Meet at Sample Building A, Gate 1",
             registration_deadline=d(days=5), action_label="Register",
             action_url="https://example.com/demo/smart-factory-trip", published=d(days=-1)),
        dict(author="staff2@kbuconnect.test", status="published", category="scholarships",
             title="Merit scholarship applications close soon", relevance="urgent",
             description="Students with strong academic results can apply for a sample merit "
                         "scholarship covering part of next semester's tuition.",
             audience_all=True, registration_deadline=d(hours=10),
             action_label="Apply", action_url="https://example.com/demo/merit-scholarship",
             published=d(days=-6)),
        dict(author="staff@kbuconnect.test", status="published", category="sports",
             title="Inter-faculty futsal tournament sign-up",
             description="Form a team of 7 and represent your faculty in the futsal tournament.",
             audience_all=True, event_at=d(days=3), location="Sample Sports Hall",
             registration_deadline=d(days=-2), action_label="Register",
             action_url="https://example.com/demo/futsal", published=d(days=-12)),
        dict(author="staff2@kbuconnect.test", status="published", category="academic",
             title="Final exam timetable published (Sample Faculty of Business)", relevance="important",
             description="The final exam timetable is now available. Check rooms and seat numbers "
                         "carefully and bring your student ID card.",
             audience_all=False, audience_faculties=["sample-business"],
             action_label="View details", action_url="https://example.com/demo/exam-timetable",
             published=d(days=-2)),
        dict(author="staff@kbuconnect.test", status="published", category="clubs",
             title="Photography club is recruiting new members", relevance="optional",
             description="No experience needed. Weekly photo walks and a year-end exhibition.",
             audience_all=True, event_at=d(days=7), location="Sample Activity Center, Room 204",
             registration_deadline=d(days=3), action_label="Join the club",
             action_url="https://example.com/demo/photo-club", published=d(hours=-5)),
        dict(author="staff2@kbuconnect.test", status="published", category="academic",
             title="Year 1 academic advising sessions",
             description="All first-year students should book a 15-minute advising session.",
             audience_all=False, audience_years=[1], registration_deadline=d(days=8),
             action_label="Book a session", action_url="https://example.com/demo/advising",
             published=d(days=-3)),
        dict(author="staff@kbuconnect.test", status="published", category="general",
             title="Library opening hours during exam period", relevance="optional",
             description="The sample central library will open until 22:00 during exam weeks.",
             audience_all=True, published=d(days=-4)),
        dict(author="staff@kbuconnect.test", status="draft", category="clubs",
             title="Club fair 2027 (draft)",
             description="Draft: details of next semester's club fair are still being confirmed.",
             audience_all=True, event_at=d(days=30), location="Sample Main Hall"),
        dict(author="staff@kbuconnect.test", status="cancelled", category="trips",
             title="Weekend volunteering trip to Kanchanaburi",
             description="This trip has been cancelled due to weather. Registered students will "
                         "be contacted.", audience_all=True, event_at=d(days=6),
             location="Kanchanaburi (sample)", registration_deadline=d(days=2),
             action_label="Register", action_url="https://example.com/demo/volunteer",
             published=d(days=-8)),
        dict(author="staff2@kbuconnect.test", status="archived", category="general",
             title="Campus Wi-Fi maintenance (completed)",
             description="Wi-Fi maintenance finished last week. Thank you for your patience.",
             audience_all=True, published=d(days=-20)),
    ]


class Command(BaseCommand):
    help = "Create KBU Connect demo users and announcements."

    def add_arguments(self, parser):
        parser.add_argument("--reset", action="store_true", help="Delete existing announcement data first.")

    @transaction.atomic
    def handle(self, *args, **options):
        now = timezone.now()
        if options["reset"]:
            EmailOutbox.objects.all().delete()
            ReminderJob.objects.all().delete()
            Notification.objects.all().delete()
            Inquiry.objects.all().delete()
            Announcement.objects.all().delete()
            self.stdout.write("Removed existing announcements, notifications and reminders.")

        users = {}
        for spec in USERS:
            spec = dict(spec)
            password = spec.pop("password")
            user, created = User.objects.get_or_create(email=spec["email"], defaults=spec)
            if created:
                user.set_password(password)
                user.save()
            users[user.email] = user

        from apps.campus.models import FAQ

        if not FAQ.objects.exists():
            for q, a, k, c in SAMPLE_FAQS:
                FAQ.objects.create(question=q, answer=a, keywords=k, category=c,
                                   created_by=users["admin@kbuconnect.test"])
            self.stdout.write("Added sample FAQ entries.")

        if Announcement.objects.filter(is_demo=True).exists():
            self.stdout.write("Demo announcements already exist (use --reset to recreate).")
            return

        for spec in announcements(now):
            spec = dict(spec)
            author = users[spec.pop("author")]
            published = spec.pop("published", None)
            status = spec.pop("status")
            a = Announcement.objects.create(
                created_by=author,
                publisher_name=author.office,
                is_demo=True,
                description=spec.pop("description") + DEMO_NOTE,
                **spec,
            )
            if status in ("published", "cancelled", "archived"):
                a.published_at = published
                a.status = "published"
                a.save()
                services.notify_new_publication(a, published)
            if status == "cancelled":
                a.status = "cancelled"
                a.cancelled_at = now - timedelta(days=1)
                a.save()
            elif status == "archived":
                a.status = "archived"
                a.save()

        # The main demo student already saved the closing-soon scholarship.
        student = users["student@kbuconnect.test"]
        scholarship = Announcement.objects.get(title__startswith="Merit scholarship")
        services.save_for_user(student, scholarship, now)

        self.stdout.write(self.style.SUCCESS("Demo data ready."))
        for spec in USERS:
            self.stdout.write(f"  {spec['role']:<8} {spec['email']:<28} {spec['password']}")
