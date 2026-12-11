from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from apps.core.catalog import CATEGORY_CODES, DEPARTMENT_TO_FACULTY, FACULTY_CODES, YEARS

User = get_user_model()


class UserSerializer(serializers.ModelSerializer):
    display_name = serializers.CharField(read_only=True)
    role_display = serializers.CharField(source="get_role_display", read_only=True)

    class Meta:
        model = User
        fields = (
            "id",
            "email",
            "first_name",
            "last_name",
            "display_name",
            "role",
            "role_display",
            "student_id",
            "faculty",
            "department",
            "year_of_study",
            "followed_categories",
            "email_reminders",
            "office",
            "date_joined",
        )
        # role is never writable through the API: no self-promotion to staff/admin.
        read_only_fields = ("id", "email", "role", "date_joined")

    def validate_faculty(self, value):
        if value and value not in FACULTY_CODES:
            raise serializers.ValidationError("Choose a faculty from the list.")
        return value

    def validate_department(self, value):
        if value and value not in DEPARTMENT_TO_FACULTY:
            raise serializers.ValidationError("Choose a department from the list.")
        return value

    def validate_year_of_study(self, value):
        if value is not None and value not in YEARS:
            raise serializers.ValidationError("Year of study must be between 1 and 6.")
        return value

    def validate_followed_categories(self, value):
        if not isinstance(value, list) or any(v not in CATEGORY_CODES for v in value):
            raise serializers.ValidationError("Unknown category.")
        return sorted(set(value))

    def validate(self, attrs):
        faculty = attrs.get("faculty", getattr(self.instance, "faculty", ""))
        department = attrs.get("department", getattr(self.instance, "department", ""))
        if department and faculty and DEPARTMENT_TO_FACULTY.get(department) != faculty:
            raise serializers.ValidationError(
                {"department": "This department does not belong to the selected faculty."}
            )
        return attrs

    def update(self, instance, validated_data):
        reminders_before = instance.email_reminders
        user = super().update(instance, validated_data)
        if user.is_student and user.email_reminders != reminders_before:
            from apps.notifications.reminders import sync_for_user

            sync_for_user(user)
        return user


class RegisterSerializer(serializers.ModelSerializer):
    """Self-registration is limited to students. Staff are created by admins.
    Any "role" sent by the client is ignored (it is not a serializer field)."""

    password = serializers.CharField(write_only=True, trim_whitespace=False)

    class Meta:
        model = User
        fields = (
            "email", "password", "first_name", "last_name", "student_id",
            "faculty", "department", "year_of_study",
        )

    validate_faculty = UserSerializer.validate_faculty
    validate_department = UserSerializer.validate_department
    validate_year_of_study = UserSerializer.validate_year_of_study

    def validate_email(self, value):
        value = value.lower().strip()
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value

    def validate(self, attrs):
        candidate = User(
            email=attrs.get("email"),
            first_name=attrs.get("first_name", ""),
            last_name=attrs.get("last_name", ""),
        )
        validate_password(attrs["password"], user=candidate)
        return attrs

    def create(self, validated_data):
        validated_data.pop("role", None)
        return User.objects.create_user(role=User.Role.STUDENT, **validated_data)


class CampusTokenObtainPairSerializer(TokenObtainPairSerializer):
    """Return the user's profile alongside the token pair on login."""

    def validate(self, attrs):
        attrs[self.username_field] = attrs.get(self.username_field, "").lower().strip()
        data = super().validate(attrs)
        data["user"] = UserSerializer(self.user).data
        return data

    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token["role"] = user.role
        token["name"] = user.display_name
        return token


class LogoutSerializer(serializers.Serializer):
    refresh = serializers.CharField()
