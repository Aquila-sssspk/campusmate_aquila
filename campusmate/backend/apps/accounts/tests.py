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

    def test_register_creates_student(self):
        response = self.client.post(
            reverse("accounts:register"),
            {
                "email": "new.student@university.ac.th",
                "password": "An0ther!Passw0rd",
                "first_name": "New",
                "last_name": "Student",
            },
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["role"], User.Role.STUDENT)

    def test_register_ignores_requested_staff_or_admin_role(self):
        for role in (User.Role.STAFF, User.Role.ADMIN):
            email = f"sneaky.{role}@example.test"
            response = self.client.post(
                reverse("accounts:register"),
                {"email": email, "password": "An0ther!Passw0rd", "first_name": "S",
                 "last_name": "N", "role": role},
            )
            self.assertEqual(response.status_code, status.HTTP_201_CREATED)
            self.assertEqual(User.objects.get(email=email).role, User.Role.STUDENT)

    def test_profile_rejects_department_from_other_faculty(self):
        self.client.force_authenticate(self.user)
        response = self.client.patch(
            reverse("accounts:me"),
            {"faculty": "sample-business", "department": "sample-software"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
