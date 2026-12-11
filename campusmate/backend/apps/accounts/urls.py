from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView

from . import microsoft_signup
from .views import LoginView, LogoutView, MeView

app_name = "accounts"

urlpatterns = [
    path("login/", LoginView.as_view(), name="login"),
    path("refresh/", TokenRefreshView.as_view(), name="token-refresh"),
    path("logout/", LogoutView.as_view(), name="logout"),
    path("microsoft/start/", microsoft_signup.start, name="microsoft-start"),
    path("microsoft/callback/", microsoft_signup.callback, name="microsoft-callback"),
    path("microsoft/verify-email/", microsoft_signup.verify_email, name="microsoft-verify-email"),
    path("microsoft/setup/", microsoft_signup.SetupView.as_view(), name="microsoft-setup"),
    path("me/", MeView.as_view(), name="me"),
]
