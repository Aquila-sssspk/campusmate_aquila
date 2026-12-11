from django.conf import settings
from django.db import models


class PrivateNotice(models.Model):
    """A notice from a staff office to ONE student (e.g. a missing document). Only the
    recipient, the sender and admins can read it; it never appears in any feed."""

    sender = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="sent_notices")
    recipient = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notices")
    title = models.CharField(max_length=200)
    message = models.TextField()
    deadline = models.DateTimeField(null=True, blank=True)
    action_required = models.BooleanField(default=True)
    read_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["recipient", "created_at"]), models.Index(fields=["sender", "created_at"])]


class FAQ(models.Model):
    question = models.CharField(max_length=250)
    answer = models.TextField()
    keywords = models.CharField(max_length=250, blank=True, help_text="Comma-separated extra search words")
    category = models.CharField(max_length=20, default="general")
    active = models.BooleanField(default=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["question"]
