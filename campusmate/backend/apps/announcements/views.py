import csv

from django.db import transaction
from django.db.models import Count, Q
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.generics import ListAPIView
from rest_framework.parsers import JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.core.permissions import IsStaffRole, IsStaffRoleOrReadOnly, IsStudentRole

from . import rules, services
from .models import (
    AfterRegistrationImage,
    ActionClick,
    Announcement,
    AnnouncementPoster,
    AnnouncementView,
    RegistrationResponse,
    Report,
    SavedAnnouncement,
)
from .serializers import AnnouncementSerializer, ManagedAnnouncementSerializer

SAVE_STATE_ORDER = {
    rules.REG_CLOSING_SOON: 0,
    rules.REG_OPEN: 1,
    rules.REG_NONE: 2,
    rules.REG_CLOSED: 3,
    rules.REG_CANCELLED: 4,
}


POSTER_MAX_BYTES = 2 * 1024 * 1024


def _read_image_upload(request):
    upload = request.FILES.get("file")
    if not upload:
        raise ValidationError({"file": "Choose an image file."})
    if upload.size > POSTER_MAX_BYTES:
        raise ValidationError({"file": "The image must be 2 MB or smaller."})
    data = upload.read()
    content_type = rules.sniff_image_type(data)
    if not content_type:
        raise ValidationError({"file": "Use a JPG, PNG, WebP or GIF image."})
    return data, content_type


def _registered_ids(user):
    if not getattr(user, "is_student", False):
        return set()
    return set(
        RegistrationResponse.objects.filter(user=user).values_list("announcement_id", flat=True)
    )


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
        return Announcement.objects.visible_to(self.request.user).select_related(
            "created_by", "poster", "after_registration_image"
        ).defer("poster__data", "after_registration_image__data")

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        ctx["now"] = timezone.now()
        ctx["saved_ids"] = _saved_ids(self.request.user)
        ctx["registered_ids"] = _registered_ids(self.request.user)
        return ctx

    def paginate_queryset(self, queryset):
        page = super().paginate_queryset(queryset)
        if page is not None:
            ids = [a.id for a in page]
            self._registration_counts = dict(
                RegistrationResponse.objects.filter(announcement_id__in=ids)
                .values_list("announcement_id")
                .annotate(n=Count("id"))
            )
        return page

    def get_serializer(self, *args, **kwargs):
        if hasattr(self, "_registration_counts"):
            kwargs.setdefault("context", self.get_serializer_context())
            kwargs["context"]["registration_counts"] = self._registration_counts
        return super().get_serializer(*args, **kwargs)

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
        items = list(queryset.order_by("-pinned", "-published_at", "-created_at"))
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
        # Deleting removes saves, notifications, reminders, registrations and metrics too.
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

    @action(
        detail=True,
        methods=["get", "post", "delete"],
        permission_classes=[IsAuthenticated],
        parser_classes=[MultiPartParser],
    )
    def poster(self, request, pk=None):
        """GET the poster image; POST (multipart "file") or DELETE it as owner/admin."""
        instance = self.get_object()
        if request.method == "GET":
            poster = AnnouncementPoster.objects.filter(announcement=instance).first()
            if not poster:
                return Response(status=status.HTTP_404_NOT_FOUND)
            response = HttpResponse(bytes(poster.data), content_type=poster.content_type)
            response["Cache-Control"] = "private, max-age=86400"
            response["X-Content-Type-Options"] = "nosniff"
            return response
        services.ensure_can_manage(request.user, instance)
        if request.method == "DELETE":
            AnnouncementPoster.objects.filter(announcement=instance).delete()
            return Response(status=status.HTTP_204_NO_CONTENT)
        data, content_type = _read_image_upload(request)
        AnnouncementPoster.objects.update_or_create(
            announcement=instance, defaults={"data": data, "content_type": content_type}
        )
        instance.save(update_fields=["updated_at"])
        return Response(self.get_serializer(Announcement.objects.get(pk=instance.pk)).data)

    @action(
        detail=True,
        methods=["get", "post", "delete"],
        permission_classes=[IsAuthenticated],
        parser_classes=[MultiPartParser],
        url_path="after-registration-image",
    )
    def after_registration_image(self, request, pk=None):
        """Image for registered students only (e.g. LINE QR). Owner/admin upload or delete."""
        instance = self.get_object()
        is_manager = services.can_manage(request.user, instance)
        if request.method == "GET":
            registered = RegistrationResponse.objects.filter(
                user=request.user, announcement=instance
            ).exists()
            if not (is_manager or registered):
                return Response({"detail": "Register first to see this."}, status=status.HTTP_403_FORBIDDEN)
            image = AfterRegistrationImage.objects.filter(announcement=instance).first()
            if not image:
                return Response(status=status.HTTP_404_NOT_FOUND)
            response = HttpResponse(bytes(image.data), content_type=image.content_type)
            response["Cache-Control"] = "private, max-age=3600"
            response["X-Content-Type-Options"] = "nosniff"
            return response
        services.ensure_can_manage(request.user, instance)
        if request.method == "DELETE":
            AfterRegistrationImage.objects.filter(announcement=instance).delete()
            return Response(status=status.HTTP_204_NO_CONTENT)
        data, content_type = _read_image_upload(request)
        AfterRegistrationImage.objects.update_or_create(
            announcement=instance, defaults={"data": data, "content_type": content_type}
        )
        return Response(self.get_serializer(Announcement.objects.get(pk=instance.pk)).data)

    @action(detail=True, methods=["get", "post", "delete"], permission_classes=[IsStudentRole],
            parser_classes=[JSONParser])
    def register(self, request, pk=None):
        """A student's own registration: GET it, POST answers (create/update), DELETE to withdraw."""
        instance = self.get_object()
        existing = RegistrationResponse.objects.filter(user=request.user, announcement=instance).first()
        if request.method == "GET":
            return Response({"answers": existing.answers if existing else None,
                             "submitted_at": existing.updated_at if existing else None})
        if not instance.registration_enabled:
            raise ValidationError("This announcement has no in-app registration form.")
        state = rules.registration_state(instance, timezone.now())
        if instance.status != Announcement.Status.PUBLISHED or state in (rules.REG_CLOSED, rules.REG_CANCELLED):
            raise ValidationError("Registration is closed for this announcement.")
        if request.method == "DELETE":
            if existing:
                existing.delete()
            return Response(status=status.HTTP_204_NO_CONTENT)
        answers, errors = rules.clean_answers(instance.registration_fields, request.data.get("answers"))
        if errors:
            raise ValidationError({"answers": errors})
        with transaction.atomic():
            # Lock the announcement row so two students can't take the last seat at once.
            locked = Announcement.objects.select_for_update().get(pk=instance.pk)
            if locked.seat_limit and not existing:
                taken = RegistrationResponse.objects.filter(announcement=locked).count()
                if taken >= locked.seat_limit:
                    raise ValidationError("Sorry, this activity is full. No seats are left.")
            RegistrationResponse.objects.update_or_create(
                user=request.user, announcement=instance, defaults={"answers": answers}
            )
        # Registering also saves the post, so deadline/location updates reach the student.
        services.save_for_user(request.user, instance)
        instance.refresh_from_db()
        data = self.get_serializer(instance, context={
            **self.get_serializer_context(), "registered_ids": _registered_ids(request.user)
        }).data
        return Response(
            {"answers": answers, "registered": True, "announcement": data},
            status=status.HTTP_201_CREATED if not existing else status.HTTP_200_OK,
        )

    @action(detail=True, methods=["get"], permission_classes=[IsStaffRole])
    def responses(self, request, pk=None):
        """Registration responses for the owner or an admin. ?export=csv downloads a CSV."""
        instance = self.get_object()
        services.ensure_can_manage(request.user, instance)
        rows = RegistrationResponse.objects.filter(announcement=instance).select_related("user")
        fields = instance.registration_fields
        if request.query_params.get("export") == "csv":
            response = HttpResponse(content_type="text/csv; charset=utf-8")
            response["Content-Disposition"] = f'attachment; filename="registrations-{instance.id}.csv"'
            response.write("\ufeff")  # BOM so Excel opens Thai text correctly
            writer = csv.writer(response)
            writer.writerow(["Submitted at", "Account email"] + [f["label"] for f in fields])
            for r in rows:
                writer.writerow(
                    [timezone.localtime(r.updated_at).strftime("%Y-%m-%d %H:%M"), r.user.email]
                    + [_csv_safe(r.answers.get(f["key"], "")) for f in fields]
                )
            return response
        return Response({
            "fields": fields,
            "count": rows.count(),
            "results": [
                {"id": r.id, "email": r.user.email, "name": r.user.display_name,
                 "answers": r.answers, "submitted_at": r.updated_at}
                for r in rows
            ],
        })

    @action(detail=True, methods=["post"], permission_classes=[IsStudentRole], parser_classes=[JSONParser])
    def report(self, request, pk=None):
        """A student flags a post for admin review (one report per student per post)."""
        instance = self.get_object()
        reason = str(request.data.get("reason", "")).strip()
        if len(reason) < 5:
            raise ValidationError({"reason": "Tell us briefly what is wrong (at least 5 characters)."})
        report, created = Report.objects.get_or_create(
            user=request.user, announcement=instance, defaults={"reason": reason[:500]}
        )
        if not created and report.resolved_at is None:
            report.reason = reason[:500]
            report.save(update_fields=["reason"])
        return Response({"reported": True}, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)

    def _ensure_admin(self, request):
        if not request.user.is_admin_role:
            raise PermissionDenied("Only admins can moderate announcements.")

    @action(detail=True, methods=["post"], permission_classes=[IsStaffRole], parser_classes=[JSONParser])
    def remove(self, request, pk=None):
        """Admin moderation: hide a post from students, with a reason shown to its author."""
        self._ensure_admin(request)
        instance = self.get_object()
        reason = str(request.data.get("reason", "")).strip()
        if len(reason) < 5:
            raise ValidationError({"reason": "Give a reason (at least 5 characters)."})
        now = timezone.now()
        with transaction.atomic():
            instance.removed_at = now
            instance.removal_reason = reason[:1000]
            instance.removed_by = request.user
            instance.save(update_fields=["removed_at", "removal_reason", "removed_by", "updated_at"])
            Report.objects.filter(announcement=instance, resolved_at__isnull=True).update(
                resolved_at=now, resolution="removed"
            )
            from apps.notifications.reminders import cancel_for_announcement

            cancel_for_announcement(instance)
            if instance.created_by_id:
                from apps.notifications.models import Notification

                Notification.objects.create(
                    user_id=instance.created_by_id, announcement=instance, type="cancelled",
                    title=f"Removed by an admin: {instance.title}",
                    body=f"Reason: {instance.removal_reason}",
                )
        return Response(self.get_serializer(instance).data)

    @action(detail=True, methods=["post"], permission_classes=[IsStaffRole])
    def restore(self, request, pk=None):
        self._ensure_admin(request)
        instance = self.get_object()
        instance.removed_at = None
        instance.removal_reason = ""
        instance.removed_by = None
        instance.save(update_fields=["removed_at", "removal_reason", "removed_by", "updated_at"])
        from apps.notifications.reminders import sync_for_announcement

        sync_for_announcement(instance)
        return Response(self.get_serializer(instance).data)

    @action(detail=False, methods=["get"], permission_classes=[IsStaffRole])
    def moderation(self, request):
        """Admin queue: open reports grouped by post, plus currently removed posts."""
        self._ensure_admin(request)
        reports = Report.objects.filter(resolved_at__isnull=True).select_related("announcement", "user")
        grouped = {}
        for r in reports:
            g = grouped.setdefault(r.announcement_id, {"announcement": r.announcement, "reports": []})
            g["reports"].append({"id": r.id, "reason": r.reason, "by": r.user.email, "created_at": r.created_at})
        ctx = self.get_serializer_context()
        removed = Announcement.objects.filter(removed_at__isnull=False).order_by("-removed_at")
        return Response({
            "reported": [
                {"announcement": AnnouncementSerializer(g["announcement"], context=ctx).data, "reports": g["reports"]}
                for g in grouped.values()
            ],
            "removed": AnnouncementSerializer(removed, many=True, context=ctx).data,
        })

    @action(detail=True, methods=["post"], permission_classes=[IsStaffRole], url_path="dismiss-reports")
    def dismiss_reports(self, request, pk=None):
        self._ensure_admin(request)
        instance = self.get_object()
        n = Report.objects.filter(announcement=instance, resolved_at__isnull=True).update(
            resolved_at=timezone.now(), resolution="dismissed"
        )
        return Response({"dismissed": n})

    @action(detail=False, methods=["get"], permission_classes=[IsStaffRole])
    def manage(self, request):
        qs = Announcement.objects.managed_by(request.user).select_related(
            "created_by", "poster", "after_registration_image"
        ).defer("poster__data", "after_registration_image__data")
        status_filter = request.query_params.get("status")
        if status_filter in Announcement.Status.values:
            qs = qs.filter(status=status_filter)
        qs = self.filter_queryset(qs).annotate(
            unique_views=Count("views", distinct=True),
            current_saves=Count("saves", distinct=True),
            link_clicks=Count("clicks", distinct=True),
            registrations_count=Count("registrations", distinct=True),
        ).order_by("-updated_at")
        page = self.paginate_queryset(qs)
        ctx = self.get_serializer_context()
        ctx["registration_counts"] = getattr(self, "_registration_counts", None)
        ser = ManagedAnnouncementSerializer(page, many=True, context=ctx)
        return self.get_paginated_response(ser.data)

    @action(detail=False, methods=["get"], permission_classes=[IsStaffRole])
    def stats(self, request):
        qs = Announcement.objects.managed_by(request.user)
        data = qs.aggregate(
            total=Count("id"),
            **{s: Count("id", filter=Q(status=s)) for s in Announcement.Status.values},
        )
        return Response(data)


def _csv_safe(value):
    """Prevent spreadsheet formula injection when staff open the CSV."""
    value = str(value)
    risky = value[:1] in ("=", "@", "\t", "\r") or (
        value[:1] in ("+", "-") and not value[1:2].isdigit()
    )
    return "'" + value if risky else value


class SavedAnnouncementsView(ListAPIView):
    """Saved posts: upcoming deadlines first; closed/cancelled stay visible at the end."""

    permission_classes = (IsStudentRole,)
    serializer_class = AnnouncementSerializer

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        ctx["now"] = timezone.now()
        ctx["saved_ids"] = _saved_ids(self.request.user)
        ctx["registered_ids"] = _registered_ids(self.request.user)
        return ctx

    def get_queryset(self):
        return Announcement.objects.filter(saves__user=self.request.user).select_related(
            "created_by", "poster", "after_registration_image"
        ).defer("poster__data", "after_registration_image__data")

    def list(self, request, *args, **kwargs):
        now = timezone.now()
        items = [a for a in self.get_queryset() if a.status != Announcement.Status.DRAFT and not a.removed_at]
        far = now.replace(year=9999)

        def key(a):
            state = rules.registration_state(a, now)
            return (SAVE_STATE_ORDER[state], a.registration_deadline or far)

        items.sort(key=key)
        page = self.paginate_queryset(items)
        return self.get_paginated_response(self.get_serializer(page, many=True).data)
