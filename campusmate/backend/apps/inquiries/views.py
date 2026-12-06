from django.db.models import Count, Q
from rest_framework import mixins, permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.core.permissions import IsStaffRole, IsStudentRole

from .models import Inquiry
from .serializers import InquiryCreateSerializer, InquiryRespondSerializer, InquirySerializer


class InquiryViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.CreateModelMixin,
    viewsets.GenericViewSet,
):
    """
    Students: list/retrieve their own inquiries, create new ones.
    Staff:    list/retrieve all inquiries, respond via POST /inquiries/{id}/respond/.

    Filters: ?status=, ?search=, ?ordering=
    """

    filterset_fields = ("status", "announcement")
    search_fields = (
        "subject",
        "message",
        "student__email",
        "student__first_name",
        "student__last_name",
    )
    ordering_fields = ("created_at", "updated_at", "status")

    def get_queryset(self):
        user = self.request.user
        queryset = Inquiry.objects.select_related("student", "announcement", "responded_by")
        if user.is_staff_role:
            return queryset
        return queryset.filter(student=user)

    def get_serializer_class(self):
        if self.action == "create":
            return InquiryCreateSerializer
        if self.action == "respond":
            return InquiryRespondSerializer
        return InquirySerializer

    def get_permissions(self):
        if self.action == "create":
            return [IsStudentRole()]
        if self.action == "respond":
            return [IsStaffRole()]
        return [permissions.IsAuthenticated()]

    def perform_create(self, serializer):
        serializer.save(student=self.request.user)

    @action(detail=True, methods=["post"])
    def respond(self, request, pk=None):
        inquiry = self.get_object()
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        inquiry.record_response(staff_user=request.user, **serializer.validated_data)
        return Response(InquirySerializer(inquiry, context=self.get_serializer_context()).data)

    @action(detail=False, methods=["get"])
    def stats(self, request):
        """Counts by status, scoped to what the caller can see."""
        data = self.get_queryset().aggregate(
            total=Count("id"),
            open=Count("id", filter=Q(status=Inquiry.Status.OPEN)),
            pending=Count("id", filter=Q(status=Inquiry.Status.PENDING)),
            resolved=Count("id", filter=Q(status=Inquiry.Status.RESOLVED)),
        )
        return Response(data, status=status.HTTP_200_OK)
