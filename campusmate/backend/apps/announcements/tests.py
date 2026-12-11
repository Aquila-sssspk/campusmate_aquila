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
