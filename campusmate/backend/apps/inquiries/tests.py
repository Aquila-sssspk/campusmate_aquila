from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.models import User
from apps.announcements.models import Announcement

from .models import Inquiry

LIST_URL = "/api/inquiries/"


class InquiryApiTests(APITestCase):
    def setUp(self):
        self.student = User.objects.create_user(email="s1@uni.ac.th", password="x")
        self.other_student = User.objects.create_user(email="s2@uni.ac.th", password="x")
        self.staff = User.objects.create_user(
            email="a@uni.ac.th", password="x", role=User.Role.STAFF
        )
        self.announcement = Announcement.objects.create(
            title="Registration open", description="Body", status=Announcement.Status.PUBLISHED, published_at=timezone.now()
        )
        self.draft = Announcement.objects.create(title="Secret draft", description="Body")
        self.own = Inquiry.objects.create(
            student=self.student, subject="Mine", message="My question here"
        )
        self.foreign = Inquiry.objects.create(
            student=self.other_student, subject="Theirs", message="Their question"
        )

    def test_student_lists_only_own_inquiries(self):
        self.client.force_authenticate(self.student)
        response = self.client.get(LIST_URL)
        self.assertEqual([i["id"] for i in response.data["results"]], [self.own.id])

    def test_student_cannot_view_other_students_inquiry(self):
        self.client.force_authenticate(self.student)
        response = self.client.get(f"{LIST_URL}{self.foreign.id}/")
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_student_creates_inquiry(self):
        self.client.force_authenticate(self.student)
        response = self.client.post(
            LIST_URL,
            {
                "subject": "Deadline",
                "message": "When is the registration deadline?",
                "announcement": self.announcement.id,
            },
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["status"], Inquiry.Status.OPEN)
        self.assertEqual(response.data["announcement_title"], self.announcement.title)

    def test_student_cannot_link_hidden_announcement(self):
        self.client.force_authenticate(self.student)
        response = self.client.post(
            LIST_URL,
            {"subject": "Draft?", "message": "What is this draft about?", "announcement": self.draft.id},
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_staff_cannot_create_inquiry(self):
        self.client.force_authenticate(self.staff)
        response = self.client.post(LIST_URL, {"subject": "Hi", "message": "Staff question"})
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_staff_sees_all_and_can_respond(self):
        self.client.force_authenticate(self.staff)
        self.assertEqual(self.client.get(LIST_URL).data["count"], 2)

        response = self.client.post(
            f"{LIST_URL}{self.own.id}/respond/",
            {"response": "Deadline is 15 December.", "status": "resolved"},
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.own.refresh_from_db()
        self.assertEqual(self.own.status, Inquiry.Status.RESOLVED)
        self.assertEqual(self.own.responded_by, self.staff)
        self.assertIsNotNone(self.own.responded_at)

    def test_student_cannot_respond(self):
        self.client.force_authenticate(self.student)
        response = self.client.post(
            f"{LIST_URL}{self.own.id}/respond/", {"response": "x", "status": "resolved"}
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_stats_are_scoped(self):
        self.client.force_authenticate(self.student)
        self.assertEqual(self.client.get(f"{LIST_URL}stats/").data["total"], 1)
        self.client.force_authenticate(self.staff)
        self.assertEqual(self.client.get(f"{LIST_URL}stats/").data["total"], 2)
