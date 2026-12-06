from django.db.models import Count, Q
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.core.permissions import IsStaffRole, IsStaffRoleOrReadOnly

from .models import Announcement
from .serializers import AnnouncementSerializer


class AnnouncementViewSet(viewsets.ModelViewSet):
    """
    list/retrieve: every authenticated user (students only see what is visible to them)
    create/update/delete: staff only

    Filters: ?category=, ?status=, ?audience=, ?search=, ?ordering=
    """

    serializer_class = AnnouncementSerializer
    permission_classes = (IsStaffRoleOrReadOnly,)
    filterset_fields = ("category", "status", "audience")
    search_fields = ("title", "content", "department")
    ordering_fields = ("publish_date", "created_at", "title")

    def get_queryset(self):
        return Announcement.objects.visible_to(self.request.user).select_related("created_by")

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)

    @action(detail=False, methods=["get"], permission_classes=[IsStaffRole])
    def stats(self, request):
        data = Announcement.objects.aggregate(
            total=Count("id"),
            published=Count("id", filter=Q(status=Announcement.Status.PUBLISHED)),
            draft=Count("id", filter=Q(status=Announcement.Status.DRAFT)),
        )
        return Response(data)
