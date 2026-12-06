from django.contrib import admin

from .models import Inquiry


@admin.register(Inquiry)
class InquiryAdmin(admin.ModelAdmin):
    list_display = ("reference", "subject", "student", "status", "created_at", "responded_by")
    list_filter = ("status", "created_at")
    search_fields = ("subject", "message", "student__email", "student__first_name")
    autocomplete_fields = ("student", "announcement", "responded_by")
    readonly_fields = ("created_at", "updated_at", "responded_at")

    @admin.display(description="Reference")
    def reference(self, obj):
        return obj.reference
