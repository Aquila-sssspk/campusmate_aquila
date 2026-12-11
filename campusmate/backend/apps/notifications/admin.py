from django.contrib import admin

from .models import EmailOutbox, Notification, ReminderJob


@admin.register(ReminderJob)
class ReminderJobAdmin(admin.ModelAdmin):
    list_display = ("user", "announcement", "status", "due_at", "deadline_at", "attempts", "sent_at")
    list_filter = ("status",)


@admin.register(EmailOutbox)
class EmailOutboxAdmin(admin.ModelAdmin):
    list_display = ("to", "subject", "transport", "created_at")
    list_filter = ("transport",)


admin.site.register(Notification)
