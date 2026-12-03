from django.urls import path

from . import views
from .settings_views import ProfileView, SignOutView, DeleteAccountView

app_name = "accounts"
urlpatterns = [
    path("profile/", ProfileView.as_view(), name="profile"),
    path("signout/", SignOutView.as_view(), name="signout"),
    path("delete/", DeleteAccountView.as_view(), name="delete"),
    path("session/", views.session, name="session"),
    path("google/config/", views.auth_config, name="google-config"),
    path("google/", views.google_login, name="google-login"),
    path("me/", views.current_user, name="me"),
    path("logout/", views.session_logout, name="logout"),
]
