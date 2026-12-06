from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path


def health_check(_request):
    return JsonResponse({"status": "ok", "service": "campusmate-api"})


admin.site.site_header = "CampusMate Administration"
admin.site.site_title = "CampusMate Admin"

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/health/", health_check, name="health"),
    path("api/auth/", include("apps.accounts.urls")),
    path("api/", include("apps.announcements.urls")),
    path("api/", include("apps.inquiries.urls")),
]
