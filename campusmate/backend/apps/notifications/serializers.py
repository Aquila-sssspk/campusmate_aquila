from rest_framework import serializers

from .models import EmailOutbox, Notification


class NotificationSerializer(serializers.ModelSerializer):
    is_read = serializers.SerializerMethodField()
    announcement_title = serializers.CharField(
        source="announcement.title", read_only=True, default=None
    )

    class Meta:
        model = Notification
        fields = (
            "id", "type", "title", "body", "announcement", "announcement_title",
            "is_read", "read_at", "created_at",
        )

    def get_is_read(self, obj) -> bool:
        return obj.read_at is not None


class EmailOutboxSerializer(serializers.ModelSerializer):
    delivered = serializers.SerializerMethodField()

    class Meta:
        model = EmailOutbox
        fields = ("id", "to", "subject", "body", "transport", "delivered", "created_at")

    def get_delivered(self, obj) -> bool:
        return obj.transport == "smtp"
