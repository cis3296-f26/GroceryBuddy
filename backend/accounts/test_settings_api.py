from unittest.mock import patch, Mock
from uuid import uuid4
import requests
from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from rest_framework.test import APIClient
from .models import GroceryProfile, SupabaseIdentity

@override_settings(SUPABASE_URL="https://example.supabase.co", SUPABASE_PUBLISHABLE_KEY="public", SUPABASE_SERVICE_ROLE_KEY="private")
class SettingsAPITests(TestCase):
    def setUp(self):
        self.subject = uuid4()
        self.user = get_user_model().objects.create_user(username="settings-user")
        SupabaseIdentity.objects.create(user=self.user, subject=self.subject)
        self.other = get_user_model().objects.create_user(username="other-user")
        GroceryProfile.objects.create(user=self.other, answers={"name": "Other"})
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION="Bearer test-token")
        patcher = patch("accounts.authentication.verify_supabase_token", return_value={"id": self.subject})
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_profile_roundtrip_and_isolation(self):
        payload = {"answers": {"name": "Alice", "height": "65", "weight": "60", "diet": "Something else", "allergies": ["Other"]}, "units": {"height": "in", "weight": "kg"}, "details": {"diet": "No pork", "allergies": "Sesame"}}
        response = self.client.patch("/api/accounts/profile/", payload, format="json")
        self.assertEqual(response.status_code, 200)
        result = self.client.get("/api/accounts/profile/")
        self.assertEqual(result.json(), payload)
        self.assertIn("no-store", result["Cache-Control"])
        self.assertEqual(self.other.grocery_profile.answers, {"name": "Other"})

    def test_validation(self):
        for payload in ({"user": self.other.pk}, {"units": {"height": "feet"}}, {"answers": {"height": "999"}}, {"answers": {"allergies": ["None", "Dairy"]}}, {"answers": {"diet": "Something else"}}, {"answers": {"name": 7}}, {"details": []}):
            with self.subTest(payload=payload):
                self.assertEqual(self.client.patch("/api/accounts/profile/", payload, format="json").status_code, 400)

    def test_auth_required(self):
        self.client.credentials()
        for method, url in (("get", "profile/"), ("post", "signout/"), ("delete", "delete/")):
            self.assertEqual(getattr(self.client, method)("/api/accounts/" + url).status_code, 401)

    @patch("accounts.settings_views.requests.post")
    def test_signout_revokes_session(self, post):
        post.return_value = Mock(status_code=204)
        self.assertEqual(self.client.post("/api/accounts/signout/", {}, format="json").status_code, 204)
        self.assertEqual(post.call_args.kwargs["headers"]["Authorization"], "Bearer test-token")
        self.assertIn("scope=global", post.call_args.args[0])

    @patch("accounts.settings_views.requests.delete")
    def test_delete_cascades_only_current_user(self, delete):
        delete.return_value = Mock(status_code=200)
        GroceryProfile.objects.create(user=self.user, answers={"name": "Alice"})
        from inventory.models import GroceryItem
        item = GroceryItem.objects.create(user=self.user, name="Milk", category="Dairy")
        other_item = GroceryItem.objects.create(user=self.other, name="Eggs", category="Eggs")
        self.assertEqual(self.client.delete("/api/accounts/delete/", {"confirmation": "DELETE"}, format="json").status_code, 204)
        self.assertFalse(get_user_model().objects.filter(pk=self.user.pk).exists())
        self.assertFalse(GroceryProfile.objects.filter(user_id=self.user.pk).exists())
        self.assertTrue(get_user_model().objects.filter(pk=self.other.pk).exists())
        self.assertTrue(delete.call_args.args[0].endswith(str(self.subject)))
        self.assertFalse(GroceryItem.objects.filter(pk=item.pk).exists())
        self.assertTrue(GroceryItem.objects.filter(pk=other_item.pk).exists())

    @patch("accounts.settings_views.requests.delete")
    def test_delete_failure_preserves_local_account(self, delete):
        for outcome in (Mock(status_code=500), requests.Timeout()):
            delete.side_effect = outcome if isinstance(outcome, Exception) else None
            delete.return_value = outcome
            self.assertEqual(self.client.delete("/api/accounts/delete/", {"confirmation": "DELETE"}, format="json").status_code, 503)
            self.assertTrue(get_user_model().objects.filter(pk=self.user.pk).exists())

    @patch("accounts.settings_views.requests.delete")
    def test_delete_requires_confirmation_and_configuration(self, delete):
        self.assertEqual(self.client.delete("/api/accounts/delete/", {}, format="json").status_code, 400)
        with override_settings(SUPABASE_SERVICE_ROLE_KEY=""):
            self.assertEqual(self.client.delete("/api/accounts/delete/", {"confirmation": "DELETE"}, format="json").status_code, 503)
        delete.assert_not_called()
