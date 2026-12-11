from django.urls import path
from rest_framework.routers import SimpleRouter

from .views import FAQViewSet, NoticeViewSet, StudentLookupView

router = SimpleRouter()
router.register("notices", NoticeViewSet, basename="notice")
router.register("faqs", FAQViewSet, basename="faq")

urlpatterns = [path("students/lookup/", StudentLookupView.as_view(), name="student-lookup")] + router.urls
