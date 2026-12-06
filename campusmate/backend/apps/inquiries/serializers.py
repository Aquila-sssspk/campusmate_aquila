from rest_framework import serializers

from apps.announcements.models import Announcement

from .models import Inquiry


class InquirySerializer(serializers.ModelSerializer):
    """Read representation used for list and detail views."""

    reference = serializers.CharField(read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    student_name = serializers.CharField(source="student.display_name", read_only=True)
    student_email = serializers.EmailField(source="student.email", read_only=True)
    announcement_title = serializers.CharField(
        source="announcement.title", read_only=True, default=None
    )
    responded_by_name = serializers.CharField(
        source="responded_by.display_name", read_only=True, default=None
    )

    class Meta:
        model = Inquiry
        fields = (
            "id",
            "reference",
            "subject",
            "message",
            "status",
            "status_display",
            "student_name",
            "student_email",
            "announcement",
            "announcement_title",
            "response",
            "responded_by_name",
            "responded_at",
            "created_at",
            "updated_at",
        )
        read_only_fields = fields


class InquiryCreateSerializer(serializers.ModelSerializer):
    """Students submit a new inquiry, optionally linked to an announcement."""

    announcement = serializers.PrimaryKeyRelatedField(
        queryset=Announcement.objects.all(), required=False, allow_null=True
    )

    class Meta:
        model = Inquiry
        fields = ("subject", "message", "announcement")

    def validate_subject(self, value: str) -> str:
        value = value.strip()
        if len(value) < 3:
            raise serializers.ValidationError("Subject must be at least 3 characters long.")
        return value

    def validate_message(self, value: str) -> str:
        value = value.strip()
        if len(value) < 10:
            raise serializers.ValidationError("Please describe your question in at least 10 characters.")
        return value

    def validate_announcement(self, announcement):
        if announcement is None:
            return None
        user = self.context["request"].user
        if not Announcement.objects.visible_to(user).filter(pk=announcement.pk).exists():
            raise serializers.ValidationError("This announcement is not available.")
        return announcement

    def to_representation(self, instance):
        return InquirySerializer(instance, context=self.context).data


class InquiryRespondSerializer(serializers.Serializer):
    """Staff reply to an inquiry and set its status."""

    response = serializers.CharField(trim_whitespace=True)
    status = serializers.ChoiceField(choices=Inquiry.Status.choices)

    def validate_response(self, value: str) -> str:
        if not value.strip():
            raise serializers.ValidationError("Response cannot be empty.")
        return value
