from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path


def health_check(_request):
    return JsonResponse({"status": "ok", "service": "kbu-connect-api"})


admin.site.site_header = "KBU Connect Administration (demo)"
admin.site.site_title = "KBU Connect Admin"

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/health/", health_check, name="health"),
    path("api/auth/", include("apps.accounts.urls")),
    path("api/", include("apps.announcements.urls")),
    path("api/", include("apps.inquiries.urls")),
    path("api/", include("apps.notifications.urls")),
    path("api/", include("apps.campus.urls")),
]
