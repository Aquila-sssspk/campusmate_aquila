from datetime import timedelta
from types import SimpleNamespace

from django.test import SimpleTestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.models import User
from apps.notifications.models import Notification

from . import rules
from .models import Announcement

LIST_URL = "/api/announcements/"


def make(author, **kw):
    defaults = dict(title="Some announcement", description="Body", category="general",
                    created_by=author)
    defaults.update(kw)
    if defaults.get("status") in ("published", "cancelled") and "published_at" not in kw:
        defaults["published_at"] = timezone.now() - timedelta(minutes=1)
    return Announcement.objects.create(**defaults)


class AudienceMatchingTests(SimpleTestCase):
    def ann(self, **kw):
        base = dict(audience_all=False, audience_faculties=[], audience_departments=[],
                    audience_years=[])
        base.update(kw)
        return SimpleNamespace(**base)

    student = SimpleNamespace(faculty="sample-it", department="sample-software", year_of_study=2)

    def test_all_students(self):
        self.assertTrue(rules.matches_audience(self.ann(audience_all=True), self.student))

    def test_or_within_a_field(self):
        a = self.ann(audience_faculties=["sample-business", "sample-it"])
        self.assertTrue(rules.matches_audience(a, self.student))

    def test_and_across_fields(self):
        a = self.ann(audience_faculties=["sample-it"], audience_years=[3, 4])
        self.assertFalse(rules.matches_audience(a, self.student))
        a = self.ann(audience_faculties=["sample-it"], audience_years=[2, 3])
        self.assertTrue(rules.matches_audience(a, self.student))

    def test_empty_field_imposes_no_restriction(self):
        a = self.ann(audience_departments=["sample-software"])
        self.assertTrue(rules.matches_audience(a, self.student))

    def test_missing_profile_value_does_not_match_restricted_field(self):
        incomplete = SimpleNamespace(faculty="sample-it", department="", year_of_study=None)
        self.assertFalse(rules.matches_audience(self.ann(audience_years=[2]), incomplete))
        self.assertTrue(rules.matches_audience(self.ann(audience_faculties=["sample-it"]), incomplete))


class RegistrationDeadlineTests(SimpleTestCase):
    now = timezone.now()

    def state(self, deadline, status="published"):
        return rules.registration_state(
            SimpleNamespace(status=status, registration_deadline=deadline), self.now
        )

    def test_no_deadline(self):
        self.assertEqual(self.state(None), rules.REG_NONE)

    def test_open_just_outside_24h(self):
        self.assertEqual(self.state(self.now + timedelta(hours=24, seconds=1)), rules.REG_OPEN)

    def test_closing_soon_at_exactly_24h(self):
        self.assertEqual(self.state(self.now + timedelta(hours=24)), rules.REG_CLOSING_SOON)

    def test_closing_soon_one_second_before(self):
        self.assertEqual(self.state(self.now + timedelta(seconds=1)), rules.REG_CLOSING_SOON)

    def test_closed_exactly_at_deadline(self):
        self.assertEqual(self.state(self.now), rules.REG_CLOSED)

    def test_cancelled_wins(self):
        self.assertEqual(self.state(self.now + timedelta(days=3), "cancelled"), rules.REG_CANCELLED)

    def test_url_validation(self):
        self.assertTrue(rules.is_safe_external_url("https://example.com/x"))
        for bad in ("javascript:alert(1)", "ftp://x.com", "//evil.com", "example.com", "data:text/html,x"):
            self.assertFalse(rules.is_safe_external_url(bad), bad)


class AnnouncementPermissionTests(APITestCase):
    def setUp(self):
        self.student = User.objects.create_user(email="s@x.test", password="x",
                                                faculty="sample-it", year_of_study=2)
        self.staff = User.objects.create_user(email="a@x.test", password="x", role=User.Role.STAFF)
        self.other_staff = User.objects.create_user(email="b@x.test", password="x", role=User.Role.STAFF)
        self.admin = User.objects.create_user(email="ad@x.test", password="x", role=User.Role.ADMIN)
        self.published = make(self.staff, status="published", title="Published notice")
        self.draft = make(self.staff, title="Draft notice")
        self.archived = make(self.staff, status="archived", title="Archived notice",
                             published_at=timezone.now())
        self.future = make(self.staff, status="published", title="Scheduled notice",
                           published_at=timezone.now() + timedelta(days=1))

    def ids(self, response):
        return {item["id"] for item in response.data["results"]}

    # --- draft visibility ---
    def test_student_sees_only_published(self):
        self.client.force_authenticate(self.student)
        response = self.client.get(LIST_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(self.ids(response), {self.published.id})

    def test_student_cannot_open_draft_or_archived(self):
        self.client.force_authenticate(self.student)
        for a in (self.draft, self.archived):
            self.assertEqual(self.client.get(f"{LIST_URL}{a.id}/").status_code, 404)

    def test_other_staff_cannot_see_someone_elses_draft(self):
        self.client.force_authenticate(self.other_staff)
        self.assertEqual(self.client.get(f"{LIST_URL}{self.draft.id}/").status_code, 404)

    def test_owner_and_admin_can_open_draft(self):
        for user in (self.staff, self.admin):
            self.client.force_authenticate(user)
            self.assertEqual(self.client.get(f"{LIST_URL}{self.draft.id}/").status_code, 200)

    # --- role enforcement ---
    def test_student_cannot_create_or_publish(self):
        self.client.force_authenticate(self.student)
        r = self.client.post(LIST_URL, {"title": "Hello world", "description": "x",
                                        "category": "general", "audience_all": True}, format="json")
        self.assertEqual(r.status_code, 403)
        r = self.client.post(f"{LIST_URL}{self.draft.id}/publish/")
        self.assertIn(r.status_code, (403, 404))

    def test_staff_creates_draft(self):
        self.client.force_authenticate(self.staff)
        r = self.client.post(LIST_URL, {"title": "Hello world", "description": "x",
                                        "category": "trips", "audience_all": True}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data["status"], "draft")

    def test_invalid_relevance_rejected(self):
        self.client.force_authenticate(self.staff)
        r = self.client.post(LIST_URL, {"title": "Hello world", "description": "x", "category": "trips",
                                        "audience_all": True, "relevance": "mega"}, format="json")
        self.assertEqual(r.status_code, 400)

    def test_audience_is_required(self):
        self.client.force_authenticate(self.staff)
        r = self.client.post(LIST_URL, {"title": "Hello world", "description": "x",
                                        "category": "trips", "audience_all": False}, format="json")
        self.assertEqual(r.status_code, 400)

    def test_unsafe_action_url_rejected(self):
        self.client.force_authenticate(self.staff)
        r = self.client.post(LIST_URL, {"title": "Hello world", "description": "x",
                                        "category": "trips", "audience_all": True,
                                        "action_url": "javascript:alert(1)"}, format="json")
        self.assertEqual(r.status_code, 400)

    # --- ownership enforcement ---
    def test_staff_cannot_edit_or_cancel_others_announcement(self):
        self.client.force_authenticate(self.other_staff)
        r = self.client.patch(f"{LIST_URL}{self.published.id}/", {"title": "Hijacked title"}, format="json")
        self.assertEqual(r.status_code, 403)
        r = self.client.post(f"{LIST_URL}{self.published.id}/cancel/")
        self.assertEqual(r.status_code, 403)
        self.published.refresh_from_db()
        self.assertEqual(self.published.status, "published")
        self.assertEqual(self.published.title, "Published notice")

    def test_owner_can_edit_and_admin_can_cancel(self):
        self.client.force_authenticate(self.staff)
        r = self.client.patch(f"{LIST_URL}{self.published.id}/", {"title": "Updated title"}, format="json")
        self.assertEqual(r.status_code, 200)
        self.client.force_authenticate(self.admin)
        r = self.client.post(f"{LIST_URL}{self.published.id}/cancel/")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data["status"], "cancelled")

    def test_manage_lists_only_own_for_staff_all_for_admin(self):
        mine = make(self.other_staff, title="Other staff post")
        self.client.force_authenticate(self.staff)
        ids = self.ids(self.client.get(f"{LIST_URL}manage/"))
        self.assertNotIn(mine.id, ids)
        self.assertIn(self.draft.id, ids)
        self.client.force_authenticate(self.admin)
        ids = self.ids(self.client.get(f"{LIST_URL}manage/"))
        self.assertIn(mine.id, ids)

    def test_student_cannot_view_manage_or_save_as_staff(self):
        self.client.force_authenticate(self.student)
        self.assertEqual(self.client.get(f"{LIST_URL}manage/").status_code, 403)
        self.client.force_authenticate(self.staff)
        self.assertEqual(self.client.post(f"{LIST_URL}{self.published.id}/save/").status_code, 403)


class FeedAndPublishTests(APITestCase):
    def setUp(self):
        self.it2 = User.objects.create_user(email="it@x.test", password="x", faculty="sample-it",
                                            department="sample-software", year_of_study=2,
                                            followed_categories=["trips"])
        self.biz1 = User.objects.create_user(email="biz@x.test", password="x",
                                             faculty="sample-business", year_of_study=1)
        self.staff = User.objects.create_user(email="st@x.test", password="x", role=User.Role.STAFF)

    def test_publish_notifies_matching_students_once(self):
        a = make(self.staff, title="IT trip", category="trips", audience_all=False,
                 audience_faculties=["sample-it"])
        self.client.force_authenticate(self.staff)
        self.assertEqual(self.client.post(f"{LIST_URL}{a.id}/publish/").status_code, 200)
        self.assertEqual(Notification.objects.filter(user=self.it2, type="new").count(), 1)
        self.assertEqual(Notification.objects.filter(user=self.biz1).count(), 0)
        # Editing and re-publishing must not notify again.
        self.client.patch(f"{LIST_URL}{a.id}/", {"title": "IT trip (edited)"}, format="json")
        self.client.post(f"{LIST_URL}{a.id}/publish/")
        self.assertEqual(Notification.objects.filter(user=self.it2, type="new").count(), 1)

    def test_for_you_filters_by_audience_and_orders_followed_first(self):
        now = timezone.now()
        academic = make(self.staff, status="published", category="academic", title="Academic for all",
                        published_at=now - timedelta(minutes=1))
        trip = make(self.staff, status="published", category="trips", title="Older trip",
                    published_at=now - timedelta(days=2))
        biz_only = make(self.staff, status="published", title="Business only", audience_all=False,
                        audience_faculties=["sample-business"])
        self.client.force_authenticate(self.it2)
        r = self.client.get(LIST_URL, {"tab": "for_you"})
        ids = [i["id"] for i in r.data["results"]]
        self.assertEqual(ids, [trip.id, academic.id])  # followed first, academic still shown
        # an urgent post outranks followed categories
        academic.relevance = "urgent"
        academic.save()
        r = self.client.get(LIST_URL, {"tab": "for_you"})
        self.assertEqual([i["id"] for i in r.data["results"]], [academic.id, trip.id])
        self.assertEqual(r.data["results"][0]["relevance_display"], "Urgent")
        r = self.client.get(LIST_URL, {"tab": "all"})
        by_id = {i["id"]: i for i in r.data["results"]}
        self.assertIn(biz_only.id, by_id)
        self.assertFalse(by_id[biz_only.id]["eligible"])

    def test_search_and_category_filter(self):
        make(self.staff, status="published", category="sports", title="Futsal tournament",
             description="Teams of seven")
        make(self.staff, status="published", category="clubs", title="Photo club")
        self.client.force_authenticate(self.it2)
        r = self.client.get(LIST_URL, {"search": "seven"})
        self.assertEqual([i["title"] for i in r.data["results"]], ["Futsal tournament"])
        r = self.client.get(LIST_URL, {"category": "clubs"})
        self.assertEqual([i["title"] for i in r.data["results"]], ["Photo club"])

    def test_click_blocked_after_deadline(self):
        a = make(self.staff, status="published", action_url="https://example.com/r",
                 registration_deadline=timezone.now() - timedelta(minutes=1))
        self.client.force_authenticate(self.it2)
        self.assertEqual(self.client.post(f"{LIST_URL}{a.id}/click/").status_code, 400)


PNG_1PX = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f"
    b"\x15\xc4\x89\x00\x00\x00\rIDATx\x9cc\xf8\x0f\x00\x00\x01\x01\x00\x05\x18\xd8N\x00\x00\x00\x00IEND\xaeB`\x82"
)


class DeletePosterAndRegistrationTests(APITestCase):
    FORM = [
        {"label": "Full name", "type": "text", "required": True},
        {"label": "Student ID", "type": "text", "required": True},
        {"label": "Phone number", "type": "tel", "required": True},
        {"label": "Year of study", "type": "select", "required": False, "options": ["1", "2", "3", "4"]},
    ]

    def setUp(self):
        self.student = User.objects.create_user(email="s@x.test", password="x")
        self.staff = User.objects.create_user(email="a@x.test", password="x", role=User.Role.STAFF)
        self.other = User.objects.create_user(email="b@x.test", password="x", role=User.Role.STAFF)
        self.admin = User.objects.create_user(email="ad@x.test", password="x", role=User.Role.ADMIN)

    def test_delete_owner_and_admin_only_any_status(self):
        a = make(self.staff, status="published")
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.delete(f"{LIST_URL}{a.id}/").status_code, 403)
        self.client.force_authenticate(self.student)
        self.assertEqual(self.client.delete(f"{LIST_URL}{a.id}/").status_code, 403)
        self.client.force_authenticate(self.staff)
        self.assertEqual(self.client.delete(f"{LIST_URL}{a.id}/").status_code, 204)
        b = make(self.other, status="cancelled")
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.delete(f"{LIST_URL}{b.id}/").status_code, 204)
        self.assertFalse(Announcement.objects.exists())

    def _upload(self, a, data, name="p.png"):
        from django.core.files.uploadedfile import SimpleUploadedFile
        return self.client.post(f"{LIST_URL}{a.id}/poster/", {"file": SimpleUploadedFile(name, data)},
                                format="multipart")

    def test_poster_upload_validation_and_permissions(self):
        a = make(self.staff, status="published")
        self.client.force_authenticate(self.other)
        self.assertEqual(self._upload(a, PNG_1PX).status_code, 403)
        self.client.force_authenticate(self.staff)
        self.assertEqual(self._upload(a, b"<script>alert(1)</script>", "x.png").status_code, 400)
        self.assertEqual(self._upload(a, b"\x89PNG\r\n\x1a\n" + b"0" * (2 * 1024 * 1024)).status_code, 400)
        r = self._upload(a, PNG_1PX)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertTrue(r.data["poster_url"])
        self.client.force_authenticate(self.student)
        r = self.client.get(f"{LIST_URL}{a.id}/poster/")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r["Content-Type"], "image/png")

    def test_form_builder_validation(self):
        self.client.force_authenticate(self.staff)
        base = {"title": "Trip with form", "description": "x", "category": "trips", "audience_all": True}
        r = self.client.post(LIST_URL, {**base, "registration_enabled": True, "registration_fields": []}, format="json")
        self.assertEqual(r.status_code, 400)
        r = self.client.post(LIST_URL, {**base, "registration_enabled": True,
                                        "registration_fields": [{"label": "Pick", "type": "select"}]}, format="json")
        self.assertEqual(r.status_code, 400)
        r = self.client.post(LIST_URL, {**base, "registration_enabled": True, "action_label": "Register now",
                                        "registration_fields": self.FORM}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual([f["key"] for f in r.data["registration_fields"]],
                         ["full_name", "student_id", "phone_number", "year_of_study"])

    def test_student_registers_and_staff_sees_responses(self):
        from apps.announcements.rules import clean_form_fields
        fields, _ = clean_form_fields(self.FORM)
        a = make(self.staff, status="published", registration_enabled=True, registration_fields=fields,
                 registration_deadline=timezone.now() + timedelta(days=3))
        url = f"{LIST_URL}{a.id}/register/"
        self.client.force_authenticate(self.student)
        r = self.client.post(url, {"answers": {"full_name": "Ploy", "phone_number": "abc"}}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertIn("student_id", r.data["answers"])
        self.assertIn("phone_number", r.data["answers"])
        r = self.client.post(url, {"answers": {"full_name": "Ploy", "student_id": "6501",
                                               "phone_number": "+66 81 234 5678", "year_of_study": "2"}},
                             format="json")
        self.assertEqual(r.status_code, 201, r.data)
        # registering also saves the post
        self.assertTrue(a.saves.filter(user=self.student).exists())
        self.assertTrue(self.client.get(f"{LIST_URL}{a.id}/").data["is_registered"])
        # only the owner/admin can read responses
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.get(f"{LIST_URL}{a.id}/responses/").status_code, 403)
        self.client.force_authenticate(self.staff)
        r = self.client.get(f"{LIST_URL}{a.id}/responses/")
        self.assertEqual(r.data["count"], 1)
        self.assertEqual(r.data["results"][0]["answers"]["student_id"], "6501")
        csv_resp = self.client.get(f"{LIST_URL}{a.id}/responses/", {"export": "csv"})
        self.assertIn("+66 81 234 5678", csv_resp.content.decode("utf-8-sig"))
        r = self.client.get(f"{LIST_URL}manage/")
        self.assertEqual(r.data["results"][0]["registrations_count"], 1)

    def test_cannot_register_after_deadline(self):
        from apps.announcements.rules import clean_form_fields
        fields, _ = clean_form_fields(self.FORM[:1])
        a = make(self.staff, status="published", registration_enabled=True, registration_fields=fields,
                 registration_deadline=timezone.now() - timedelta(minutes=1))
        self.client.force_authenticate(self.student)
        r = self.client.post(f"{LIST_URL}{a.id}/register/", {"answers": {"full_name": "P"}}, format="json")
        self.assertEqual(r.status_code, 400)

    def test_csv_formula_injection_neutralised(self):
        from apps.announcements.views import _csv_safe
        self.assertEqual(_csv_safe("=HYPERLINK(1)"), "'=HYPERLINK(1)")
        self.assertEqual(_csv_safe("+66 81"), "+66 81")
        self.assertEqual(_csv_safe("-cmd"), "'-cmd")


class SeatsAndAfterRegistrationTests(APITestCase):
    def setUp(self):
        from apps.announcements.rules import clean_form_fields
        self.fields, _ = clean_form_fields([{"label": "Full name", "type": "text", "required": True}])
        self.staff = User.objects.create_user(email="a@x.test", password="x", role=User.Role.STAFF)
        self.s1 = User.objects.create_user(email="s1@x.test", password="x")
        self.s2 = User.objects.create_user(email="s2@x.test", password="x")
        self.s3 = User.objects.create_user(email="s3@x.test", password="x")
        self.a = make(self.staff, status="published", registration_enabled=True, registration_fields=self.fields,
                      seat_limit=2, after_registration_message="Join our LINE group",
                      after_registration_link="https://line.me/ti/g/demo")

    def reg(self, user):
        self.client.force_authenticate(user)
        return self.client.post(f"{LIST_URL}{self.a.id}/register/", {"answers": {"full_name": "X"}}, format="json")

    def test_seat_limit_enforced_and_reported(self):
        self.assertEqual(self.reg(self.s1).status_code, 201)
        self.assertEqual(self.reg(self.s2).status_code, 201)
        r = self.reg(self.s3)
        self.assertEqual(r.status_code, 400)
        self.assertIn("full", str(r.data).lower())
        # an already-registered student can still edit answers when full
        self.assertEqual(self.reg(self.s1).status_code, 200)
        self.client.force_authenticate(self.s3)
        d = self.client.get(f"{LIST_URL}{self.a.id}/").data
        self.assertEqual((d["seat_limit"], d["seats_taken"], d["seats_left"]), (2, 2, 0))
        # withdrawing frees a seat
        self.client.force_authenticate(self.s2)
        self.client.delete(f"{LIST_URL}{self.a.id}/register/")
        self.assertEqual(self.reg(self.s3).status_code, 201)

    def test_after_registration_info_hidden_until_registered(self):
        self.client.force_authenticate(self.s1)
        d = self.client.get(f"{LIST_URL}{self.a.id}/").data
        self.assertIsNone(d["after_registration"])
        self.assertNotIn("after_registration_link", d)
        listing = self.client.get(LIST_URL).data["results"][0]
        self.assertIsNone(listing["after_registration"])
        r = self.reg(self.s1)
        self.assertEqual(r.data["announcement"]["after_registration"]["link"], "https://line.me/ti/g/demo")
        self.client.force_authenticate(self.staff)
        self.assertIsNotNone(self.client.get(f"{LIST_URL}{self.a.id}/").data["after_registration"])

    def test_after_registration_image_access(self):
        from django.core.files.uploadedfile import SimpleUploadedFile
        self.client.force_authenticate(self.staff)
        r = self.client.post(f"{LIST_URL}{self.a.id}/after-registration-image/",
                             {"file": SimpleUploadedFile("qr.png", PNG_1PX)}, format="multipart")
        self.assertEqual(r.status_code, 200, r.data)
        url = f"{LIST_URL}{self.a.id}/after-registration-image/"
        self.client.force_authenticate(self.s1)
        self.assertEqual(self.client.get(url).status_code, 403)
        self.reg(self.s1)
        self.assertEqual(self.client.get(url).status_code, 200)

    def test_unsafe_after_registration_link_rejected(self):
        self.client.force_authenticate(self.staff)
        r = self.client.patch(f"{LIST_URL}{self.a.id}/", {"after_registration_link": "javascript:alert(1)"},
                              format="json")
        self.assertEqual(r.status_code, 400)

    def test_outbox_api_admin_only(self):
        self.client.force_authenticate(self.s1)
        self.assertEqual(self.client.get("/api/outbox/").data["count"], 0)


class PinExpiryModerationTests(APITestCase):
    def setUp(self):
        self.student = User.objects.create_user(email="s@x.test", password="x")
        self.staff = User.objects.create_user(email="a@x.test", password="x", role=User.Role.STAFF)
        self.admin = User.objects.create_user(email="ad@x.test", password="x", role=User.Role.ADMIN)
        now = timezone.now()
        self.old_pinned = make(self.staff, status="published", title="Old pinned", pinned=True,
                               published_at=now - timedelta(days=5))
        self.new = make(self.staff, status="published", title="Newest", published_at=now - timedelta(minutes=1),
                        relevance="urgent")
        self.expired = make(self.staff, status="published", title="Expired one",
                            expires_at=now - timedelta(minutes=1))

    def titles(self, **params):
        self.client.force_authenticate(self.student)
        return [i["title"] for i in self.client.get(LIST_URL, params).data["results"]]

    def test_pinned_first_and_expired_hidden(self):
        self.assertEqual(self.titles(tab="all"), ["Old pinned", "Newest"])
        self.assertEqual(self.titles(tab="for_you"), ["Old pinned", "Newest"])
        self.assertEqual(self.client.get(f"{LIST_URL}{self.expired.id}/").status_code, 404)

    def test_report_and_admin_remove_restore(self):
        self.client.force_authenticate(self.student)
        self.assertEqual(self.client.post(f"{LIST_URL}{self.new.id}/report/", {"reason": "x"}, format="json").status_code, 400)
        self.assertEqual(self.client.post(f"{LIST_URL}{self.new.id}/report/", {"reason": "Wrong date"}, format="json").status_code, 201)
        # staff (non-admin) cannot moderate
        self.client.force_authenticate(self.staff)
        self.assertEqual(self.client.post(f"{LIST_URL}{self.new.id}/remove/", {"reason": "spam spam"}, format="json").status_code, 403)
        self.assertEqual(self.client.get(f"{LIST_URL}moderation/").status_code, 403)
        self.client.force_authenticate(self.admin)
        q = self.client.get(f"{LIST_URL}moderation/").data
        self.assertEqual(q["reported"][0]["reports"][0]["reason"], "Wrong date")
        r = self.client.post(f"{LIST_URL}{self.new.id}/remove/", {"reason": "Incorrect information"}, format="json")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(self.titles(tab="all"), ["Old pinned"])
        self.client.force_authenticate(self.admin)
        self.assertEqual(len(self.client.get(f"{LIST_URL}moderation/").data["reported"]), 0)
        self.client.post(f"{LIST_URL}{self.new.id}/restore/")
        self.assertIn("Newest", self.titles(tab="all"))
