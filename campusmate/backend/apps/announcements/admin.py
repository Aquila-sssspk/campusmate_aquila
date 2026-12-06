from django.contrib import admin

from .models import Announcement


@admin.register(Announcement)
class AnnouncementAdmin(admin.ModelAdmin):
    list_display = ("title", "category", "audience", "status", "publish_date", "created_by")
    list_filter = ("status", "category", "audience", "publish_date")
    search_fields = ("title", "content", "department")
    date_hierarchy = "publish_date"
    autocomplete_fields = ("created_by",)
    readonly_fields = ("created_at", "updated_at")
