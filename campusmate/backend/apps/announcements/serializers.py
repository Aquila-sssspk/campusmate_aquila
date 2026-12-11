from django.utils import timezone
from rest_framework import serializers

from apps.core.catalog import DEPARTMENT_TO_FACULTY, FACULTY_CODES, YEARS

from . import rules
from .models import Announcement

EXCERPT_LENGTH = 160


class AnnouncementSerializer(serializers.ModelSerializer):
    category_display = serializers.CharField(source="get_category_display", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    relevance_display = serializers.CharField(source="get_relevance_display", read_only=True)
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
    seats_taken = serializers.SerializerMethodField()
    is_expired = serializers.SerializerMethodField()
    open_reports = serializers.SerializerMethodField()
    seats_left = serializers.SerializerMethodField()
    after_registration = serializers.SerializerMethodField()
    after_registration_message = serializers.CharField(
        write_only=True, required=False, allow_blank=True, max_length=2000
    )
    after_registration_link = serializers.CharField(
        write_only=True, required=False, allow_blank=True, max_length=500
    )
    seat_limit = serializers.IntegerField(required=False, allow_null=True, min_value=1, max_value=100000)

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
            "relevance",
            "relevance_display",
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
            "seat_limit",
            "pinned",
            "expires_at",
            "is_expired",
            "removed_at",
            "removal_reason",
            "open_reports",
            "seats_taken",
            "seats_left",
            "after_registration",
            "after_registration_message",
            "after_registration_link",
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
            "removed_at",
            "removal_reason",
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

    def get_is_expired(self, obj) -> bool:
        return bool(obj.expires_at and obj.expires_at <= self._now())

    def get_open_reports(self, obj):
        user = self._user()
        if not getattr(user, "is_admin_role", False):
            return None
        return obj.reports.filter(resolved_at__isnull=True).count()

    def _seats_taken(self, obj):
        counts = self.context.get("registration_counts")
        if counts is not None:
            return counts.get(obj.id, 0)
        return obj.registrations.count()

    def get_seats_taken(self, obj):
        return self._seats_taken(obj) if obj.registration_enabled else None

    def get_seats_left(self, obj):
        if not obj.seat_limit:
            return None
        if not obj.registration_enabled:
            return obj.seat_limit  # informational only: no in-app registration to count
        return max(0, obj.seat_limit - self._seats_taken(obj))

    def get_after_registration(self, obj):
        """Only managers and students who registered can see this."""
        from .services import can_manage

        user = self._user()
        allowed = bool(user) and (can_manage(user, obj) or self.get_is_registered(obj))
        if not allowed:
            return None
        try:
            image = obj.after_registration_image
            image_url = (
                f"/announcements/{obj.id}/after-registration-image/"
                f"?v={int(image.updated_at.timestamp())}"
            )
        except Exception:  # noqa: BLE001 - RelatedObjectDoesNotExist
            image_url = None
        if not (obj.after_registration_message or obj.after_registration_link or image_url):
            return None
        return {
            "message": obj.after_registration_message,
            "link": obj.after_registration_link,
            "image_url": image_url,
        }

    def validate_after_registration_link(self, value):
        value = (value or "").strip()
        if value and not rules.is_safe_external_url(value):
            raise serializers.ValidationError("Use a full http:// or https:// link.")
        return value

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
