from rest_framework.test import APITestCase

from apps.accounts.models import User
from apps.notifications.models import Notification

from .models import FAQ, PrivateNotice


class NoticeTests(APITestCase):
    def setUp(self):
        self.s1 = User.objects.create_user(email="s1@x.test", password="x", student_id="6501234")
        self.s2 = User.objects.create_user(email="s2@x.test", password="x", student_id="6505678")
        self.staff = User.objects.create_user(email="st@x.test", password="x", role=User.Role.STAFF, office="Finance")
        self.staff2 = User.objects.create_user(email="st2@x.test", password="x", role=User.Role.STAFF)

    def send(self, sid="6501234"):
        self.client.force_authenticate(self.staff)
        return self.client.post("/api/notices/", {"student_id": sid, "title": "Missing document",
                                                  "message": "Please bring your ID copy."}, format="json")

    def test_lookup_exact_only_and_staff_only(self):
        self.client.force_authenticate(self.s2)
        self.assertEqual(self.client.get("/api/students/lookup/", {"student_id": "6501234"}).status_code, 403)
        self.client.force_authenticate(self.staff)
        self.assertEqual(self.client.get("/api/students/lookup/", {"student_id": "6501"}).status_code, 404)
        self.assertEqual(self.client.get("/api/students/lookup/", {"student_id": "6501234"}).data["email"], "s1@x.test")

    def test_send_and_privacy(self):
        self.assertEqual(self.send("nope").status_code, 400)
        r = self.send()
        self.assertEqual(r.status_code, 201, r.data)
        nid = r.data["id"]
        self.assertTrue(Notification.objects.filter(user=self.s1, type="notice").exists())
        # students cannot send
        self.client.force_authenticate(self.s1)
        self.assertEqual(self.client.post("/api/notices/", {"student_id": "6505678", "title": "Hi there",
                                                            "message": "x"}, format="json").status_code, 403)
        self.assertEqual(self.client.get("/api/notices/").data["count"], 1)
        # other student and other staff cannot see it
        self.client.force_authenticate(self.s2)
        self.assertEqual(self.client.get("/api/notices/").data["count"], 0)
        self.assertEqual(self.client.get(f"/api/notices/{nid}/").status_code, 404)
        self.client.force_authenticate(self.staff2)
        self.assertEqual(self.client.get("/api/notices/").data["count"], 0)

    def test_read_and_complete(self):
        nid = self.send().data["id"]
        self.client.force_authenticate(self.s1)
        self.client.post(f"/api/notices/{nid}/complete/")
        n = PrivateNotice.objects.get(pk=nid)
        self.assertIsNotNone(n.read_at)
        self.assertIsNotNone(n.completed_at)
        self.client.force_authenticate(self.staff)
        self.assertIsNotNone(self.client.get("/api/notices/").data["results"][0]["completed_at"])


class FAQTests(APITestCase):
    def setUp(self):
        self.student = User.objects.create_user(email="s@x.test", password="x")
        self.staff = User.objects.create_user(email="st@x.test", password="x", role=User.Role.STAFF)
        self.other = User.objects.create_user(email="o@x.test", password="x", role=User.Role.STAFF)
        FAQ.objects.create(question="How do I turn email reminders off?", answer="Profile", keywords="email")
        FAQ.objects.create(question="Where is the library?", answer="Building A", keywords="books")
        FAQ.objects.create(question="Hidden entry", answer="x", active=False)

    def test_search_ranks_and_hides_inactive(self):
        self.client.force_authenticate(self.student)
        r = self.client.get("/api/faqs/", {"q": "how can I stop reminder emails"})
        self.assertEqual(r.data["results"][0]["question"], "How do I turn email reminders off?")
        self.assertEqual(self.client.get("/api/faqs/").data["count"], 2)

    def test_only_staff_edit_own(self):
        self.client.force_authenticate(self.student)
        self.assertEqual(self.client.post("/api/faqs/", {"question": "New question?", "answer": "A"}).status_code, 403)
        self.client.force_authenticate(self.staff)
        r = self.client.post("/api/faqs/", {"question": "New question?", "answer": "A"})
        self.assertEqual(r.status_code, 201)
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.patch(f"/api/faqs/{r.data['id']}/", {"answer": "B"}).status_code, 403)
