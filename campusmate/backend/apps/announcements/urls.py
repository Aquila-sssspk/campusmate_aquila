from django.urls import path
from rest_framework.routers import SimpleRouter

from .views import AnnouncementViewSet, SavedAnnouncementsView

router = SimpleRouter()
router.register("announcements", AnnouncementViewSet, basename="announcement")

urlpatterns = [path("saved/", SavedAnnouncementsView.as_view(), name="saved")] + router.urls
