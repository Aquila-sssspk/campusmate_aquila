from django.db.models import Count, Q
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.generics import ListAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.core.permissions import IsStaffRole, IsStaffRoleOrReadOnly, IsStudentRole

from . import rules, services
from .models import ActionClick, Announcement, AnnouncementView, SavedAnnouncement
from .serializers import AnnouncementSerializer, ManagedAnnouncementSerializer

SAVE_STATE_ORDER = {
    rules.REG_CLOSING_SOON: 0,
    rules.REG_OPEN: 1,
    rules.REG_NONE: 2,
    rules.REG_CLOSED: 3,
    rules.REG_CANCELLED: 4,
}


def _saved_ids(user):
    if not getattr(user, "is_student", False):
        return set()
    return set(SavedAnnouncement.objects.filter(user=user).values_list("announcement_id", flat=True))


class AnnouncementViewSet(viewsets.ModelViewSet):
    """
    list:      ?tab=for_you|all  ?search=  ?category=
    retrieve:  records a unique view for students
    create/update/delete: staff (own) or admin; enforced on the server
    publish/archive/cancel: POST actions
    save:      POST to save, DELETE to unsave (students)
    click:     POST, records an action-link click and returns the validated URL
    manage:    GET, staff dashboard list with metrics (?status=)
    """

    serializer_class = AnnouncementSerializer
    permission_classes = (IsStaffRoleOrReadOnly,)
    filterset_fields = ()
    search_fields = ()
    ordering_fields = ()

    def get_queryset(self):
        return Announcement.objects.visible_to(self.request.user).select_related("created_by")

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        ctx["now"] = timezone.now()
        ctx["saved_ids"] = _saved_ids(self.request.user)
        return ctx

    def filter_queryset(self, queryset):
        params = self.request.query_params
        search = params.get("search", "").strip()
        if search:
            queryset = queryset.filter(Q(title__icontains=search) | Q(description__icontains=search))
        category = params.get("category", "").strip()
        if category and category != "all":
            queryset = queryset.filter(category=category)
        return queryset

    def list(self, request, *args, **kwargs):
        user = request.user
        queryset = self.filter_queryset(self.get_queryset())
        if user.is_student:
            queryset = queryset.filter(
                status__in=[Announcement.Status.PUBLISHED, Announcement.Status.CANCELLED]
            )
        else:
            queryset = queryset.student_visible()
        items = list(queryset)
        if request.query_params.get("tab") == "for_you" and user.is_student:
            items = [a for a in items if rules.matches_audience(a, user)]
            items.sort(key=lambda a: rules.for_you_sort_key(a, user.followed_categories))
        page = self.paginate_queryset(items)
        serializer = self.get_serializer(page, many=True)
        return self.get_paginated_response(serializer.data)

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        if request.user.is_student:
            AnnouncementView.objects.get_or_create(user=request.user, announcement=instance)
        return Response(self.get_serializer(instance).data)

    def perform_create(self, serializer):
        user = self.request.user
        serializer.save(
            created_by=user,
            status=Announcement.Status.DRAFT,
            publisher_name=serializer.validated_data.get("publisher_name") or user.office,
        )

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        services.ensure_can_manage(request.user, instance)
        serializer = self.get_serializer(instance, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        services.apply_update(instance, request.user, serializer.validated_data)
        return Response(self.get_serializer(instance).data)

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        services.ensure_can_manage(request.user, instance)
        if instance.status != Announcement.Status.DRAFT:
            raise ValidationError("Only drafts can be deleted. Archive or cancel published posts.")
        instance.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    def _workflow(self, request, fn):
        instance = self.get_object()
        fn(instance, request.user)
        instance.refresh_from_db()
        return Response(self.get_serializer(instance).data)

    @action(detail=True, methods=["post"], permission_classes=[IsStaffRole])
    def publish(self, request, pk=None):
        return self._workflow(request, services.publish)

    @action(detail=True, methods=["post"], permission_classes=[IsStaffRole])
    def archive(self, request, pk=None):
        return self._workflow(request, services.archive)

    @action(detail=True, methods=["post"], permission_classes=[IsStaffRole])
    def cancel(self, request, pk=None):
        return self._workflow(request, services.cancel)

    @action(detail=True, methods=["post", "delete"], permission_classes=[IsStudentRole])
    def save(self, request, pk=None):
        instance = self.get_object()
        if request.method == "DELETE":
            services.unsave_for_user(request.user, instance)
            reminder = None
        else:
            reminder = services.save_for_user(request.user, instance)
        data = self.get_serializer(instance, context={
            **self.get_serializer_context(), "saved_ids": _saved_ids(request.user)
        }).data
        data["reminder_scheduled_for"] = reminder.due_at if reminder else None
        return Response(data)

    @action(detail=True, methods=["post"], permission_classes=[IsAuthenticated])
    def click(self, request, pk=None):
        instance = self.get_object()
        if not rules.is_safe_external_url(instance.action_url):
            raise ValidationError("This announcement has no valid link.")
        state = rules.registration_state(instance, timezone.now())
        if state in (rules.REG_CLOSED, rules.REG_CANCELLED):
            raise ValidationError("Registration is closed for this announcement.")
        if request.user.is_student:
            ActionClick.objects.create(user=request.user, announcement=instance)
        return Response({"url": instance.action_url})

    @action(detail=False, methods=["get"], permission_classes=[IsStaffRole])
    def manage(self, request):
        qs = Announcement.objects.managed_by(request.user).select_related("created_by")
        status_filter = request.query_params.get("status")
        if status_filter in Announcement.Status.values:
            qs = qs.filter(status=status_filter)
        qs = self.filter_queryset(qs).annotate(
            unique_views=Count("views", distinct=True),
            current_saves=Count("saves", distinct=True),
            link_clicks=Count("clicks", distinct=True),
        ).order_by("-updated_at")
        page = self.paginate_queryset(qs)
        ser = ManagedAnnouncementSerializer(page, many=True, context=self.get_serializer_context())
        return self.get_paginated_response(ser.data)

    @action(detail=False, methods=["get"], permission_classes=[IsStaffRole])
    def stats(self, request):
        qs = Announcement.objects.managed_by(request.user)
        data = qs.aggregate(
            total=Count("id"),
            **{s: Count("id", filter=Q(status=s)) for s in Announcement.Status.values},
        )
        return Response(data)


class SavedAnnouncementsView(ListAPIView):
    """Saved posts: upcoming deadlines first; closed/cancelled stay visible at the end."""

    permission_classes = (IsStudentRole,)
    serializer_class = AnnouncementSerializer

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        ctx["now"] = timezone.now()
        ctx["saved_ids"] = _saved_ids(self.request.user)
        return ctx

    def get_queryset(self):
        return Announcement.objects.filter(saves__user=self.request.user).select_related("created_by")

    def list(self, request, *args, **kwargs):
        now = timezone.now()
        items = [a for a in self.get_queryset() if a.status != Announcement.Status.DRAFT]
        far = now.replace(year=9999)

        def key(a):
            state = rules.registration_state(a, now)
            return (SAVE_STATE_ORDER[state], a.registration_deadline or far)

        items.sort(key=key)
        page = self.paginate_queryset(items)
        return self.get_paginated_response(self.get_serializer(page, many=True).data)
