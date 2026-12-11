from django.contrib import admin

from .models import ActionClick, Announcement, AnnouncementView, SavedAnnouncement


@admin.register(Announcement)
class AnnouncementAdmin(admin.ModelAdmin):
    list_display = ("title", "category", "status", "published_at", "registration_deadline", "created_by")
    list_filter = ("status", "category", "is_demo")
    search_fields = ("title", "description")
    autocomplete_fields = ("created_by",)
    readonly_fields = ("created_at", "updated_at", "publish_notified_at")


admin.site.register(SavedAnnouncement)
admin.site.register(AnnouncementView)
admin.site.register(ActionClick)
