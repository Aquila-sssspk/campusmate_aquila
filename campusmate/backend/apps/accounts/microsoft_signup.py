import logging
from time import time
from uuid import UUID, uuid4

import msal
from django.conf import settings
from django.contrib.auth.password_validation import validate_password
from django.core import signing
from django.core.exceptions import ValidationError
from django.core.mail import send_mail
from django.core.validators import validate_email
from django.db import IntegrityError, transaction
from django.http import HttpResponseRedirect
from django.middleware.csrf import get_token
from django.urls import reverse
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import csrf_protect
from django.views.decorators.http import require_GET
from requests import RequestException
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from .models import User
from .serializers import UserSerializer

logger = logging.getLogger(__name__)
SETUP_TTL = 900
FLOW_KEY = "microsoft_signup_flow"
SETUP_KEY = "microsoft_signup_setup"
EMAIL_SALT = "accounts.microsoft-signup.email"


def signup_url(path):
    return settings.FRONTEND_URL + path


def redirect_to_signup(status=None):
    query = f"?status={status}" if status else ""
    return HttpResponseRedirect(signup_url("/signup" + query))


def enabled():
    return all((
        settings.MICROSOFT_TENANT_ID,
        settings.MICROSOFT_CLIENT_ID,
        settings.MICROSOFT_CLIENT_SECRET,
        settings.MICROSOFT_STUDENT_EMAIL_DOMAINS,
    ))


def microsoft_client():
    tenant = UUID(settings.MICROSOFT_TENANT_ID)
    return msal.ConfidentialClientApplication(
        settings.MICROSOFT_CLIENT_ID,
        authority=f"https://login.microsoftonline.com/{tenant}",
        client_credential=settings.MICROSOFT_CLIENT_SECRET,
        exclude_scopes=["offline_access"],
        timeout=10,
    )


def university_email(value):
    if not isinstance(value, str):
        return ""
    email = value.strip().lower()
    try:
        validate_email(email)
    except ValidationError:
        return ""
    domains = {domain.lower() for domain in settings.MICROSOFT_STUDENT_EMAIL_DOMAINS}
    return email if len(email) <= 254 and email.rsplit("@", 1)[1] in domains else ""


def active_setup(request):
    setup = request.session.get(SETUP_KEY)
    if setup and time() < setup["expires"] and enabled():
        return setup
    request.session.pop(SETUP_KEY, None)
    return None


@never_cache
@require_GET
def start(request):
    if not enabled():
        return redirect_to_signup("unavailable")
    request.session.pop(SETUP_KEY, None)
    request.session.pop(FLOW_KEY, None)
    try:
        flow = microsoft_client().initiate_auth_code_flow(
            ["email"], redirect_uri=signup_url(reverse("accounts:microsoft-callback"))
        )
    except (ValueError, RequestException):
        logger.warning("Could not start Microsoft signup.")
        return redirect_to_signup("unavailable")
    if "auth_uri" not in flow:
        return redirect_to_signup("unavailable")
    request.session[FLOW_KEY] = {"flow": flow, "expires": time() + SETUP_TTL}
    return HttpResponseRedirect(flow["auth_uri"])


@never_cache
@require_GET
def callback(request):
    saved = request.session.pop(FLOW_KEY, None)
    if not enabled() or not saved or time() >= saved["expires"]:
        return redirect_to_signup("expired")
    try:
        result = microsoft_client().acquire_token_by_auth_code_flow(
            saved["flow"], request.GET.dict()
        )
    except (ValueError, RequestException):
        return redirect_to_signup("failed")

    claims = result.get("id_token_claims") or {}
    try:
        tenant_id = UUID(claims.get("tid", ""))
        object_id = UUID(claims.get("oid", ""))
    except (ValueError, TypeError, AttributeError):
        return redirect_to_signup("failed")
    if tenant_id != UUID(settings.MICROSOFT_TENANT_ID):
        return redirect_to_signup("failed")

    student_role = settings.MICROSOFT_STUDENT_ROLE
    roles = claims.get("roles")
    has_role = student_role and isinstance(roles, list) and student_role in roles
    if not has_role and str(object_id) not in settings.MICROSOFT_STUDENT_OBJECT_IDS:
        return redirect_to_signup("ineligible")

    email = university_email(claims.get(settings.MICROSOFT_TRUSTED_EMAIL_CLAIM))
    if User.objects.filter(microsoft_object_id=object_id).exists():
        return redirect_to_signup("existing")
    if email and User.objects.filter(email__iexact=email).exists():
        return redirect_to_signup("existing")

    request.session.cycle_key()
    request.session[SETUP_KEY] = {
        "nonce": uuid4().hex,
        "tenant": str(tenant_id),
        "object_id": str(object_id),
        "email": email,
        "expires": time() + SETUP_TTL,
    }
    return redirect_to_signup()


@never_cache
@require_GET
def verify_email(request):
    setup = active_setup(request)
    try:
        proof = signing.loads(request.GET.get("proof", ""), salt=EMAIL_SALT, max_age=SETUP_TTL)
    except signing.BadSignature:
        return redirect_to_signup("expired")
    if not setup or proof != [setup["nonce"], setup.get("pending_email")]:
        return redirect_to_signup("expired")
    setup["email"] = setup.pop("pending_email")
    request.session[SETUP_KEY] = setup
    return redirect_to_signup()


class StudentSetupSerializer(UserSerializer):
    password = serializers.CharField(write_only=True, trim_whitespace=False, max_length=256)

    class Meta(UserSerializer.Meta):
        fields = ("first_name", "last_name", "faculty", "department", "year_of_study", "password")
        extra_kwargs = {
            "first_name": {"required": True, "allow_blank": False},
            "last_name": {"required": True, "allow_blank": False},
            "faculty": {"required": True, "allow_blank": False},
            "department": {"required": True, "allow_blank": False},
            "year_of_study": {"required": True, "allow_null": False},
        }


@method_decorator(never_cache, name="dispatch")
@method_decorator(csrf_protect, name="dispatch")
class SetupView(APIView):
    authentication_classes = ()
    permission_classes = ()
    throttle_classes = (ScopedRateThrottle,)
    throttle_scope = "student_signup"

    def get(self, request):
        setup = active_setup(request)
        return Response({
            "enabled": enabled(),
            "active": bool(setup),
            "email": setup["email"] if setup else "",
            "csrfToken": get_token(request),
        })

    def post(self, request):
        setup = active_setup(request)
        if not setup:
            return Response({"detail": "Verify your Microsoft account first."}, status=403)
        if not setup["email"]:
            return self.send_verification(request, setup)

        serializer = StudentSetupSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        user = User(
            email=setup["email"],
            microsoft_tenant_id=setup["tenant"],
            microsoft_object_id=setup["object_id"],
            role=User.Role.STUDENT,
            first_name=data["first_name"],
            last_name=data["last_name"],
            faculty=data["faculty"],
            department=data["department"],
            year_of_study=data["year_of_study"],
        )
        try:
            validate_password(data["password"], user=user)
        except ValidationError as error:
            raise serializers.ValidationError({"password": error.messages}) from error
        user.set_password(data["password"])

        try:
            with transaction.atomic():
                if User.objects.filter(email__iexact=user.email).exists():
                    raise IntegrityError("Email already in use")
                user.save(force_insert=True)
        except IntegrityError:
            return Response({"detail": "An account already exists. Sign in or contact support."}, status=409)

        request.session.pop(SETUP_KEY, None)
        return Response(UserSerializer(user).data, status=201)

    def send_verification(self, request, setup):
        email = university_email(request.data.get("email"))
        if not email:
            raise serializers.ValidationError({"email": "Enter your university email address."})
        if not settings.SMTP_HOST:
            return Response({"detail": "University email verification is unavailable."}, status=503)
        proof = signing.dumps([setup["nonce"], email], salt=EMAIL_SALT)
        url = signup_url(reverse("accounts:microsoft-verify-email")) + f"?proof={proof}"
        try:
            send_mail(
                "Verify your KBU Connect email",
                f"Open this link in the browser where you started signup:\n\n{url}",
                settings.DEFAULT_FROM_EMAIL,
                [email],
            )
        except OSError:
            logger.warning("Could not deliver KBU Connect signup verification email.")
            return Response({"detail": "Could not send the verification email."}, status=503)
        setup["pending_email"] = email
        request.session[SETUP_KEY] = setup
        return Response({"detail": "Check your university email and open the link in this browser."})
