import requests
from django.conf import settings
from django.contrib.auth import logout
from django.db import transaction
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.authentication import get_authorization_header
from .authentication import SupabaseAuthentication
from .models import GroceryProfile
from .serializers import ProfileSerializer

@method_decorator(never_cache, name="dispatch")
class AccountView(APIView):
    authentication_classes = (SupabaseAuthentication,)
    permission_classes = (IsAuthenticated,)

class ProfileView(AccountView):
    def get(self, request):
        profile, _ = GroceryProfile.objects.get_or_create(user=request.user)
        return Response(ProfileSerializer(profile).data)

    def patch(self, request):
        profile, _ = GroceryProfile.objects.get_or_create(user=request.user)
        serializer = ProfileSerializer(profile, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

class SignOutView(AccountView):
    def post(self, request):
        token = get_authorization_header(request).split()[1].decode("ascii")
        try:
            response = requests.post(f"{settings.SUPABASE_URL}/auth/v1/logout?scope=global", headers={"apikey": settings.SUPABASE_PUBLISHABLE_KEY, "Authorization": f"Bearer {token}"}, timeout=(3.05, 10), allow_redirects=False)
        except requests.RequestException:
            return Response({"detail": "Sign-out service unavailable. Please try again."}, status=503)
        if response.status_code not in (200, 204):
            return Response({"detail": "Could not sign out. Please try again."}, status=503)
        logout(request)
        return Response(status=204)

class DeleteAccountView(AccountView):
    def delete(self, request):
        if not isinstance(request.data, dict) or request.data != {"confirmation": "DELETE"}:
            return Response({"detail": "Account deletion confirmation required."}, status=400)
        if not settings.SUPABASE_SERVICE_ROLE_KEY:
            return Response({"detail": "Account deletion is not configured."}, status=503)
        # Lock the owner while deleting. Never accept an owner ID from the client.
        with transaction.atomic():
            user = type(request.user).objects.select_for_update().get(pk=request.user.pk)
            subject = user.supabase_identity.subject
            try:
                response = requests.delete(f"{settings.SUPABASE_URL}/auth/v1/admin/users/{subject}", headers={"apikey": settings.SUPABASE_SERVICE_ROLE_KEY, "Authorization": f"Bearer {settings.SUPABASE_SERVICE_ROLE_KEY}"}, timeout=(3.05, 10), allow_redirects=False)
            except requests.RequestException:
                return Response({"detail": "Account deletion unavailable. Please try again."}, status=503)
            if response.status_code not in (200, 204, 404):
                return Response({"detail": "Could not delete account. Please try again."}, status=503)
            user.delete()
        logout(request)
        return Response(status=204)
