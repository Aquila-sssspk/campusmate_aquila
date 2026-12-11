"""
Email adapter.

If SMTP_HOST is configured, mail is sent through Django's SMTP backend.
Otherwise it is only written to the local development outbox (EmailOutbox with
transport="dev-outbox") and is NOT delivered to anyone.
Every message is recorded in EmailOutbox either way.
"""
from django.conf import settings
from django.core.mail import send_mail

from .models import EmailOutbox

TRANSPORT_SMTP = "smtp"
TRANSPORT_DEV = "dev-outbox"


def smtp_configured() -> bool:
    return bool(getattr(settings, "SMTP_HOST", ""))


def deliver(to: str, subject: str, body: str) -> str:
    """Send (or not) and return the transport used. Raises on SMTP failure."""
    if smtp_configured():
        send_mail(
            subject,
            body,
            settings.DEFAULT_FROM_EMAIL,
            [to],
            fail_silently=False,
        )
        return TRANSPORT_SMTP
    return TRANSPORT_DEV


def record(to: str, subject: str, body: str, transport: str, reminder_job=None) -> EmailOutbox:
    return EmailOutbox.objects.create(
        to=to, subject=subject, body=body, transport=transport, reminder_job=reminder_job
    )
