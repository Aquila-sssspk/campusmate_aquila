import re

from django.utils import timezone
from rest_framework import serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import User
from apps.core.catalog import DEPARTMENT_LABELS, FACULTY_LABELS
from apps.core.permissions import IsStaffRole
from apps.notifications.models import Notification

from .models import FAQ, PrivateNotice


def _student_summary(u):
    return {
        "id": u.id,
        "name": u.display_name,
        "student_id": u.student_id,
        "email": u.email,
        "faculty": FACULTY_LABELS.get(u.faculty, ""),
        "department": DEPARTMENT_LABELS.get(u.department, ""),
        "year_of_study": u.year_of_study,
    }


class StudentLookupView(APIView):
    """Staff look up ONE student by exact student ID (no browsing or partial search)."""

    permission_classes = (IsStaffRole,)

    def get(self, request):
        sid = request.query_params.get("student_id", "").strip()
        if not sid:
            raise ValidationError({"student_id": "Enter a student ID."})
        student = User.objects.filter(role=User.Role.STUDENT, student_id__iexact=sid, is_active=True).first()
        if not student:
            return Response({"detail": "No student with that ID."}, status=status.HTTP_404_NOT_FOUND)
        return Response(_student_summary(student))


class NoticeSerializer(serializers.ModelSerializer):
    student_id = serializers.CharField(write_only=True)
    recipient = serializers.SerializerMethodField()
    sender_name = serializers.SerializerMethodField()

    class Meta:
        model = PrivateNotice
        fields = ("id", "student_id", "recipient", "sender_name", "title", "message", "deadline",
                  "action_required", "read_at", "completed_at", "created_at")
        read_only_fields = ("read_at", "completed_at", "created_at")

    def get_recipient(self, obj):
        return _student_summary(obj.recipient)

    def get_sender_name(self, obj):
        return obj.sender.office or obj.sender.display_name

    def validate_title(self, v):
        v = v.strip()
        if len(v) < 3:
            raise serializers.ValidationError("Title is too short.")
        return v

    def validate_message(self, v):
        v = v.strip()
        if not v:
            raise serializers.ValidationError("Write a message.")
        return v

    def validate_student_id(self, v):
        student = User.objects.filter(role=User.Role.STUDENT, student_id__iexact=v.strip(), is_active=True).first()
        if not student:
            raise serializers.ValidationError("No student with that ID.")
        return student


class NoticeViewSet(viewsets.ModelViewSet):
    """
    Students: list their own notices, mark read / done.
    Staff: send notices (POST) and see the ones they sent (?box=sent). Admins see all sent.
    """

    serializer_class = NoticeSerializer
    permission_classes = (IsAuthenticated,)
    http_method_names = ["get", "post", "delete", "head", "options"]

    def get_queryset(self):
        user = self.request.user
        qs = PrivateNotice.objects.select_related("recipient", "sender")
        if user.is_student:
            return qs.filter(recipient=user)
        if user.is_admin_role:
            return qs
        return qs.filter(sender=user)

    def create(self, request, *args, **kwargs):
        if not request.user.is_staff_role:
            raise PermissionDenied("Only staff can send private notices.")
        ser = self.get_serializer(data=request.data)
        ser.is_valid(raise_exception=True)
        student = ser.validated_data.pop("student_id")
        notice = ser.save(sender=request.user, recipient=student)
        Notification.objects.create(
            user=student, type="notice", title=f"Private notice: {notice.title}",
            body=f"From {request.user.office or request.user.display_name}. Only you can see this.",
        )
        return Response(self.get_serializer(notice).data, status=status.HTTP_201_CREATED)

    def destroy(self, request, *args, **kwargs):
        notice = self.get_object()
        if not (request.user.is_admin_role or notice.sender_id == request.user.id):
            raise PermissionDenied("Only the sender can delete this notice.")
        notice.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    def _student_action(self, request, field):
        notice = self.get_object()
        if notice.recipient_id != request.user.id:
            raise PermissionDenied("Only the recipient can do this.")
        now = timezone.now()
        if not notice.read_at:
            notice.read_at = now
        if field == "completed_at":
            notice.completed_at = None if notice.completed_at else now
        notice.save()
        return Response(self.get_serializer(notice).data)

    @action(detail=True, methods=["post"])
    def read(self, request, pk=None):
        return self._student_action(request, "read_at")

    @action(detail=True, methods=["post"])
    def complete(self, request, pk=None):
        return self._student_action(request, "completed_at")


class FAQSerializer(serializers.ModelSerializer):
    can_edit = serializers.SerializerMethodField()

    class Meta:
        model = FAQ
        fields = ("id", "question", "answer", "keywords", "category", "active", "updated_at", "can_edit")

    def get_can_edit(self, obj):
        user = getattr(self.context.get("request"), "user", None)
        if not user or not user.is_authenticated or not user.is_staff_role:
            return False
        return user.is_admin_role or obj.created_by_id == user.id

    def validate_question(self, v):
        v = v.strip()
        if len(v) < 5:
            raise serializers.ValidationError("Question is too short.")
        return v

    def validate_answer(self, v):
        v = v.strip()
        if not v:
            raise serializers.ValidationError("Write an answer.")
        return v


_WORD = re.compile(r"[\w']+", re.UNICODE)
_STOP = {"the", "a", "an", "is", "are", "to", "of", "for", "in", "on", "how", "do", "i", "can",
         "what", "when", "where", "my", "me", "and", "or", "it", "does", "with", "about"}


def _stem(w):
    for suffix in ("ing", "es", "s"):
        if len(w) > len(suffix) + 3 and w.endswith(suffix):
            return w[: -len(suffix)]
    return w


def _tokens(text):
    return {_stem(w) for w in _WORD.findall((text or "").lower()) if w not in _STOP and len(w) > 1}


class FAQViewSet(viewsets.ModelViewSet):
    """
    Everyone signed in can read and search (?q=). Staff and admins create/edit;
    staff edit their own entries, admins edit all.
    """

    serializer_class = FAQSerializer
    permission_classes = (IsAuthenticated,)

    def get_queryset(self):
        qs = FAQ.objects.all()
        if not self.request.user.is_staff_role:
            qs = qs.filter(active=True)
        return qs

    def list(self, request, *args, **kwargs):
        qs = list(self.get_queryset())
        q = request.query_params.get("q", "").strip()
        if q:
            words = _tokens(q)
            scored = []
            for f in qs:
                score = 3 * len(words & _tokens(f.question)) + 2 * len(words & _tokens(f.keywords)) \
                    + len(words & _tokens(f.answer))
                if q.lower() in f.question.lower():
                    score += 5
                if score:
                    scored.append((score, f))
            scored.sort(key=lambda t: -t[0])
            qs = [f for _, f in scored]
        data = self.get_serializer(qs[:50], many=True).data
        return Response({"count": len(qs), "results": data, "query": q})

    def _check_write(self, obj=None):
        user = self.request.user
        if not user.is_staff_role:
            raise PermissionDenied("Only staff can edit the FAQ.")
        if obj is not None and not user.is_admin_role and obj.created_by_id != user.id:
            raise PermissionDenied("You can only edit FAQ entries you created.")

    def perform_create(self, serializer):
        self._check_write()
        serializer.save(created_by=self.request.user)

    def perform_update(self, serializer):
        self._check_write(serializer.instance)
        serializer.save()

    def perform_destroy(self, instance):
        self._check_write(instance)
        instance.delete()


