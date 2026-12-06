from datetime import timedelta

from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.models import User

from .models import Announcement

LIST_URL = "/api/announcements/"


class AnnouncementApiTests(APITestCase):
    def setUp(self):
        self.student = User.objects.create_user(email="s@uni.ac.th", password="x")
        self.staff = User.objects.create_user(
            email="a@uni.ac.th", password="x", role=User.Role.STAFF
        )
        today = timezone.localdate()
        self.published = Announcement.objects.create(
            title="Published notice", content="Body", status=Announcement.Status.PUBLISHED
        )
        self.draft = Announcement.objects.create(title="Draft notice", content="Body")
        self.staff_only = Announcement.objects.create(
            title="Staff only notice",
            content="Body",
            status=Announcement.Status.PUBLISHED,
            audience=Announcement.Audience.STAFF_ONLY,
        )
        self.scheduled = Announcement.objects.create(
            title="Future notice",
            content="Body",
            status=Announcement.Status.PUBLISHED,
            publish_date=today + timedelta(days=3),
        )

    def _ids(self, response):
        return {item["id"] for item in response.data["results"]}

    def test_student_sees_only_visible_announcements(self):
        self.client.force_authenticate(self.student)
        response = self.client.get(LIST_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(self._ids(response), {self.published.id})

    def test_student_cannot_open_draft(self):
        self.client.force_authenticate(self.student)
        response = self.client.get(f"{LIST_URL}{self.draft.id}/")
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_staff_sees_all(self):
        self.client.force_authenticate(self.staff)
        response = self.client.get(LIST_URL)
        self.assertEqual(len(response.data["results"]), 4)

    def test_student_cannot_create(self):
        self.client.force_authenticate(self.student)
        response = self.client.post(LIST_URL, {"title": "Hello world", "content": "x"})
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_staff_can_create_and_owner_is_recorded(self):
        self.client.force_authenticate(self.staff)
        response = self.client.post(
            LIST_URL,
            {
                "title": "Library hours extended",
                "content": "The library is open until midnight.",
                "category": "general",
                "status": "published",
            },
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Announcement.objects.get(pk=response.data["id"]).created_by, self.staff)

    def test_filter_by_category(self):
        Announcement.objects.create(
            title="Exam room change",
            content="Body",
            status=Announcement.Status.PUBLISHED,
            category=Announcement.Category.EXAMINATION,
        )
        self.client.force_authenticate(self.student)
        response = self.client.get(LIST_URL, {"category": "examination"})
        self.assertEqual(len(response.data["results"]), 1)

    def test_stats_is_staff_only(self):
        self.client.force_authenticate(self.student)
        self.assertEqual(
            self.client.get(f"{LIST_URL}stats/").status_code, status.HTTP_403_FORBIDDEN
        )
        self.client.force_authenticate(self.staff)
        response = self.client.get(f"{LIST_URL}stats/")
        self.assertEqual(response.data, {"total": 4, "published": 3, "draft": 1})
