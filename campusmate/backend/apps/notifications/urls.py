from django.urls import path

from . import views

urlpatterns = [
    path("notifications/", views.NotificationListView.as_view(), name="notifications"),
    path("notifications/unread-count/", views.UnreadCountView.as_view(), name="notifications-unread"),
    path("notifications/read-all/", views.NotificationReadAllView.as_view(), name="notifications-read-all"),
    path("notifications/<int:pk>/read/", views.NotificationReadView.as_view(), name="notification-read"),
    path("outbox/", views.OutboxView.as_view(), name="outbox"),
    path("meta/", views.meta_view, name="meta"),
    path("cron/reminders/", views.cron_reminders_view, name="cron-reminders"),
]
