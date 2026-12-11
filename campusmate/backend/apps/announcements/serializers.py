from django.utils import timezone
from rest_framework import serializers

from apps.core.catalog import DEPARTMENT_TO_FACULTY, FACULTY_CODES, YEARS

from . import rules
from .models import Announcement

EXCERPT_LENGTH = 160


class AnnouncementSerializer(serializers.ModelSerializer):
    category_display = serializers.CharField(source="get_category_display", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    publisher = serializers.CharField(read_only=True)
    created_by_name = serializers.CharField(
        source="created_by.display_name", read_only=True, default=None
    )
    excerpt = serializers.SerializerMethodField()
    audience_summary = serializers.SerializerMethodField()
    registration_state = serializers.SerializerMethodField()
    eligible = serializers.SerializerMethodField()
    is_saved = serializers.SerializerMethodField()
    can_manage = serializers.SerializerMethodField()
    has_action = serializers.SerializerMethodField()
    poster_url = serializers.SerializerMethodField()
    is_registered = serializers.SerializerMethodField()
    registration_open = serializers.SerializerMethodField()

    class Meta:
        model = Announcement
        fields = (
            "id",
            "title",
            "description",
            "excerpt",
            "category",
            "category_display",
            "status",
            "status_display",
            "audience_all",
            "audience_faculties",
            "audience_departments",
            "audience_years",
            "audience_summary",
            "event_at",
            "location",
            "registration_deadline",
            "registration_state",
            "action_label",
            "action_url",
            "has_action",
            "registration_enabled",
            "registration_fields",
            "registration_open",
            "is_registered",
            "poster_url",
            "publisher",
            "publisher_name",
            "created_by_name",
            "is_demo",
            "published_at",
            "cancelled_at",
            "created_at",
            "updated_at",
            "eligible",
            "is_saved",
            "can_manage",
        )
        read_only_fields = (
            "id",
            "status",
            "is_demo",
            "published_at",
            "cancelled_at",
            "created_at",
            "updated_at",
        )

    # ----- computed -----
    def _now(self):
        return self.context.get("now") or timezone.now()

    def _user(self):
        request = self.context.get("request")
        return getattr(request, "user", None)

    def get_excerpt(self, obj) -> str:
        text = " ".join(obj.description.split())
        if len(text) <= EXCERPT_LENGTH:
            return text
        return text[:EXCERPT_LENGTH].rsplit(" ", 1)[0] + "…"

    def get_audience_summary(self, obj) -> str:
        return rules.audience_summary(obj)

    def get_registration_state(self, obj) -> str:
        return rules.registration_state(obj, self._now())

    def get_eligible(self, obj):
        user = self._user()
        if not user or not getattr(user, "is_student", False):
            return None
        return rules.matches_audience(obj, user)

    def get_is_saved(self, obj) -> bool:
        saved = self.context.get("saved_ids")
        if saved is None:
            return False
        return obj.id in saved

    def get_can_manage(self, obj) -> bool:
        from .services import can_manage

        user = self._user()
        return bool(user) and can_manage(user, obj)

    def get_has_action(self, obj) -> bool:
        return rules.is_safe_external_url(obj.action_url)

    def get_poster_url(self, obj):
        try:
            poster = obj.poster
        except Exception:  # noqa: BLE001 - RelatedObjectDoesNotExist
            return None
        return f"/announcements/{obj.id}/poster/?v={int(poster.updated_at.timestamp())}"

    def get_is_registered(self, obj) -> bool:
        registered = self.context.get("registered_ids")
        return bool(registered) and obj.id in registered

    def get_registration_open(self, obj) -> bool:
        return obj.status == "published" and rules.registration_state(obj, self._now()) in (
            rules.REG_NONE, rules.REG_OPEN, rules.REG_CLOSING_SOON
        )

    def validate_registration_fields(self, value):
        fields, error = rules.clean_form_fields(value or [])
        if error:
            raise serializers.ValidationError(error)
        return fields

    # ----- validation -----
    def validate_title(self, value: str) -> str:
        value = value.strip()
        if len(value) < 5:
            raise serializers.ValidationError("Title must be at least 5 characters long.")
        return value

    def validate_description(self, value: str) -> str:
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Description cannot be empty.")
        return value

    def validate_action_url(self, value: str) -> str:
        value = (value or "").strip()
        if value and not rules.is_safe_external_url(value):
            raise serializers.ValidationError("Use a full http:// or https:// link.")
        return value

    def validate_audience_faculties(self, value):
        bad = [v for v in value or [] if v not in FACULTY_CODES]
        if bad:
            raise serializers.ValidationError(f"Unknown faculty: {', '.join(map(str, bad))}")
        return sorted(set(value or []))

    def validate_audience_departments(self, value):
        bad = [v for v in value or [] if v not in DEPARTMENT_TO_FACULTY]
        if bad:
            raise serializers.ValidationError(f"Unknown department: {', '.join(map(str, bad))}")
        return sorted(set(value or []))

    def validate_audience_years(self, value):
        try:
            years = sorted({int(v) for v in value or []})
        except (TypeError, ValueError):
            raise serializers.ValidationError("Years must be numbers.")
        if any(y not in YEARS for y in years):
            raise serializers.ValidationError("Year of study must be between 1 and 6.")
        return years

    def validate(self, attrs):
        get = lambda k: attrs.get(k, getattr(self.instance, k, None))  # noqa: E731
        if not get("audience_all") and not (
            get("audience_faculties") or get("audience_departments") or get("audience_years")
        ):
            raise serializers.ValidationError(
                {"audience_all": "Choose 'All students' or at least one faculty, department or year."}
            )
        if get("audience_all"):
            attrs["audience_faculties"] = []
            attrs["audience_departments"] = []
            attrs["audience_years"] = []
        if get("registration_enabled") and not get("registration_fields"):
            raise serializers.ValidationError(
                {"registration_fields": "Add at least one field to the registration form."}
            )
        if get("action_label") and not get("action_url") and not get("registration_enabled"):
            raise serializers.ValidationError(
                {"action_url": "Add a link, or turn on the in-app registration form."}
            )
        deadline = get("registration_deadline")
        event_at = get("event_at")
        if deadline and event_at and deadline > event_at:
            raise serializers.ValidationError(
                {"registration_deadline": "Registration should close before the event starts."}
            )
        return attrs


class ManagedAnnouncementSerializer(AnnouncementSerializer):
    """Adds engagement metrics for the staff dashboard."""

    unique_views = serializers.IntegerField(read_only=True)
    registrations_count = serializers.IntegerField(read_only=True)
    current_saves = serializers.IntegerField(read_only=True)
    link_clicks = serializers.IntegerField(read_only=True)

    class Meta(AnnouncementSerializer.Meta):
        fields = AnnouncementSerializer.Meta.fields + (
            "unique_views", "current_saves", "link_clicks", "registrations_count"
        )
