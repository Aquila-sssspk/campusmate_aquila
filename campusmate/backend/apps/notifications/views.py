from django.utils import timezone
from rest_framework import generics
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.catalog import catalog_payload

from .email import smtp_configured
from .models import EmailOutbox, Notification
from .serializers import EmailOutboxSerializer, NotificationSerializer


class NotificationListView(generics.ListAPIView):
    """The signed-in user's own inbox. ?unread=1 for unread only."""

    serializer_class = NotificationSerializer

    def get_queryset(self):
        qs = Notification.objects.filter(user=self.request.user).select_related("announcement")
        if self.request.query_params.get("unread") in ("1", "true"):
            qs = qs.filter(read_at__isnull=True)
        return qs

    def list(self, request, *args, **kwargs):
        response = super().list(request, *args, **kwargs)
        response.data["unread"] = Notification.objects.filter(
            user=request.user, read_at__isnull=True
        ).count()
        return response


class NotificationReadView(APIView):
    def post(self, request, pk):
        Notification.objects.filter(user=request.user, pk=pk, read_at__isnull=True).update(
            read_at=timezone.now()
        )
        return Response({"ok": True})


class NotificationReadAllView(APIView):
    def post(self, request):
        n = Notification.objects.filter(user=request.user, read_at__isnull=True).update(
            read_at=timezone.now()
        )
        return Response({"marked": n})


class UnreadCountView(APIView):
    def get(self, request):
        return Response(
            {"unread": Notification.objects.filter(user=request.user, read_at__isnull=True).count()}
        )


class OutboxView(generics.ListAPIView):
    """
    Local development email outbox. Students and staff see emails addressed to them;
    admins see all. Rows with transport="dev-outbox" were NOT delivered.
    """

    serializer_class = EmailOutboxSerializer

    def get_queryset(self):
        user = self.request.user
        if user.is_admin_role:
            return EmailOutbox.objects.all()
        return EmailOutbox.objects.filter(to__iexact=user.email)

    def list(self, request, *args, **kwargs):
        response = super().list(request, *args, **kwargs)
        response.data["smtp_configured"] = smtp_configured()
        return response


@api_view(["GET"])
@permission_classes([AllowAny])
def meta_view(_request):
    return Response(catalog_payload())


@api_view(["GET", "POST"])
@authentication_classes([])  # the Bearer value is the cron secret, not a JWT
@permission_classes([AllowAny])
def cron_reminders_view(request):
    """
    Scheduler entry point for the reminder worker (e.g. Vercel Cron).
    Requires "Authorization: Bearer <CRON_SECRET>"; disabled when CRON_SECRET is unset.
    """
    import hmac

    from django.conf import settings

    from .reminders import process_due_reminders

    secret = settings.CRON_SECRET
    supplied = request.headers.get("Authorization", "")
    if not secret or not hmac.compare_digest(supplied, f"Bearer {secret}"):
        return Response({"detail": "Forbidden"}, status=403)
    return Response(process_due_reminders())
