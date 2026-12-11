from unittest.mock import patch
from uuid import uuid4

from django.test import override_settings
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from .models import User


class AuthTests(APITestCase):
    def setUp(self):
        self.password = "Str0ng!Passw0rd"
        self.user = User.objects.create_user(
            email="student@university.ac.th",
            password=self.password,
            first_name="Somchai",
            last_name="Jaidee",
        )

    def test_login_returns_tokens_and_user(self):
        response = self.client.post(
            reverse("accounts:login"),
            {"email": "STUDENT@university.ac.th", "password": self.password},
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("access", response.data)
        self.assertIn("refresh", response.data)
        self.assertEqual(response.data["user"]["role"], User.Role.STUDENT)

    def test_login_with_wrong_password_fails(self):
        response = self.client.post(
            reverse("accounts:login"),
            {"email": self.user.email, "password": "wrong"},
        )
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_me_requires_authentication(self):
        response = self.client.get(reverse("accounts:me"))
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_me_returns_profile(self):
        self.client.force_authenticate(self.user)
        response = self.client.get(reverse("accounts:me"))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["display_name"], "Somchai Jaidee")

    def test_user_cannot_change_own_role(self):
        self.client.force_authenticate(self.user)
        self.client.patch(reverse("accounts:me"), {"role": User.Role.STAFF})
        self.user.refresh_from_db()
        self.assertEqual(self.user.role, User.Role.STUDENT)

    def test_public_registration_is_closed(self):
        response = self.client.post("/api/auth/register/", {"email": "anyone@example.com"})
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_profile_rejects_department_from_other_faculty(self):
        self.client.force_authenticate(self.user)
        response = self.client.patch(
            reverse("accounts:me"),
            {"faculty": "sample-business", "department": "sample-software"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


TENANT = str(uuid4())
STUDENT = str(uuid4())
STUDENT_EMAIL = "new.student@university.ac.th"


@override_settings(
    MICROSOFT_TENANT_ID=TENANT,
    MICROSOFT_CLIENT_ID="client-id",
    MICROSOFT_CLIENT_SECRET="test-secret",
    MICROSOFT_STUDENT_ROLE="KBU.Student",
    MICROSOFT_STUDENT_EMAIL_DOMAINS=["university.ac.th"],
    MICROSOFT_TRUSTED_EMAIL_CLAIM="email",
)
class MicrosoftSignupTests(APITestCase):
    profile = {
        "first_name": "New",
        "last_name": "Student",
        "password": "An0ther!Passw0rd",
        "faculty": "sample-it",
        "department": "sample-software",
        "year_of_study": 2,
    }

    def verify(self, **overrides):
        claims = {"tid": TENANT, "oid": STUDENT, "roles": ["KBU.Student"], "email": STUDENT_EMAIL}
        claims.update(overrides)
        with patch("apps.accounts.microsoft_signup.microsoft_client") as factory:
            client = factory.return_value
            client.initiate_auth_code_flow.return_value = {
                "auth_uri": "https://login.microsoftonline.com/authorize", "state": "test"
            }
            client.acquire_token_by_auth_code_flow.return_value = {"id_token_claims": claims}
            self.client.get(reverse("accounts:microsoft-start"))
            return self.client.get(reverse("accounts:microsoft-callback"), {"state": "test"})

    def test_setup_requires_a_verified_session(self):
        response = self.client.post(reverse("accounts:microsoft-setup"), self.profile)
        self.assertEqual(response.status_code, 403)
        self.assertFalse(User.objects.exists())

    def test_rejects_wrong_tenant_and_nonstudents(self):
        self.assertIn("status=failed", self.verify(tid=str(uuid4())).url)
        self.assertIn("status=ineligible", self.verify(roles=[]).url)
        self.assertFalse(User.objects.exists())

    def test_signup_uses_verified_email_and_existing_password_login(self):
        self.assertTrue(self.verify().url.endswith("/signup"))
        url = reverse("accounts:microsoft-setup")
        response = self.client.post(url, {
            **self.profile, "email": "another@example.com", "role": "admin",
        })
        self.assertEqual(response.status_code, 201, response.data)
        user = User.objects.get()
        self.assertEqual(user.email, STUDENT_EMAIL)
        self.assertEqual(str(user.microsoft_object_id), STUDENT)
        self.assertEqual(user.role, User.Role.STUDENT)
        self.assertTrue(user.check_password(self.profile["password"]))
        self.assertEqual(self.client.post(url, self.profile).status_code, 403)
        login = self.client.post(reverse("accounts:login"), {
            "email": STUDENT_EMAIL, "password": self.profile["password"],
        })
        self.assertEqual(login.status_code, 200)
        self.assertIn("access", login.data)

    def test_existing_account_is_never_linked_by_email(self):
        user = User.objects.create_user(email=STUDENT_EMAIL, password="OriginalPassword!1")
        self.assertIn("status=existing", self.verify().url)
        user.refresh_from_db()
        self.assertIsNone(user.microsoft_object_id)

    def test_setup_post_requires_csrf_in_browser(self):
        self.client.handler.enforce_csrf_checks = True
        self.verify()
        url = reverse("accounts:microsoft-setup")
        state = self.client.get(url).data
        self.assertEqual(self.client.post(url, self.profile).status_code, 403)
        response = self.client.post(url, self.profile, HTTP_X_CSRFTOKEN=state["csrfToken"])
        self.assertEqual(response.status_code, 201, response.data)

    @override_settings(MICROSOFT_TRUSTED_EMAIL_CLAIM="", SMTP_HOST="smtp.example.test")
    def test_mailbox_link_is_required_when_the_claim_is_unconfigured(self):
        self.verify()
        url = reverse("accounts:microsoft-setup")
        self.assertEqual(self.client.get(url).data["email"], "")
        with patch("apps.accounts.microsoft_signup.send_mail", return_value=1) as send:
            response = self.client.post(url, {"email": STUDENT_EMAIL})
        self.assertEqual(response.status_code, 200)
        proof = send.call_args.args[1].split("proof=", 1)[1]
        self.client.get(reverse("accounts:microsoft-verify-email"), {"proof": proof})
        self.assertEqual(self.client.get(url).data["email"], STUDENT_EMAIL)
        self.assertEqual(self.client.post(url, self.profile).status_code, 201)
