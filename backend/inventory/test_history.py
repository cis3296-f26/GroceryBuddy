from datetime import datetime, timezone
from uuid import uuid4
from unittest.mock import patch
from django.contrib.auth import get_user_model
from django.core.cache import cache
from rest_framework.test import APITestCase
from .models import GroceryItem, GroceryEvent

class GroceryHistoryTests(APITestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(username='history-user')
        self.other = get_user_model().objects.create_user(username='other-history')
        self.client.force_authenticate(self.user)
        self.item = GroceryItem.objects.create(user=self.user, name='Milk', category='Dairy', quantity=5)
        self.url = f'/api/inventory/items/{self.item.pk}/finish/'
        self.payload = {'outcome': 'tossed', 'quantity': 2, 'request_id': str(uuid4())}
        cache.clear()

    def event(self, kind, quantity, date, user=None):
        item = self.item
        e = GroceryEvent.record(item, kind, quantity)
        if user:
            e.user = user
            e.save(update_fields=['user'])
        GroceryEvent.objects.filter(pk=e.pk).update(occurred_at=datetime.fromisoformat(date).replace(tzinfo=timezone.utc))
        return e

    def test_partial_finish_is_idempotent_and_snapshots_survive_changes(self):
        first = self.client.post(self.url, self.payload, format='json')
        self.assertEqual(first.status_code, 200)
        self.assertEqual(self.client.post(self.url, self.payload, format='json').data['event_id'], first.data['event_id'])
        self.item.refresh_from_db()
        self.assertEqual(self.item.quantity, 3)
        self.assertEqual(GroceryEvent.objects.count(), 1)
        self.item.name = 'Renamed'
        self.item.save()
        self.item.delete()
        self.assertEqual(GroceryEvent.objects.get().name, 'Milk')
        self.assertEqual(self.client.post(self.url, self.payload, format='json').status_code, 200)

    def test_invalid_actions_preserve_inventory(self):
        for update in ({'quantity': 6}, {'quantity': 0}, {'outcome': 'deleted'}, {'request_id': 'bad'}, {'owner': self.other.pk}):
            self.assertEqual(self.client.post(self.url, {**self.payload, **update}, format='json').status_code, 400)
        self.item.refresh_from_db()
        self.assertEqual(self.item.quantity, 5)
        self.assertEqual(GroceryEvent.objects.count(), 0)

    def test_used_and_tossed_are_distinct_and_cannot_exceed_remaining(self):
        self.client.post(self.url, self.payload, format='json')
        used = {**self.payload, 'request_id': str(uuid4()), 'outcome': 'used', 'quantity': 3}
        self.assertEqual(self.client.post(self.url, used, format='json').status_code, 200)
        self.assertEqual(set(GroceryEvent.objects.values_list('kind', flat=True)), {'used', 'tossed'})
        self.assertEqual(self.client.post(self.url, {**used, 'request_id': str(uuid4())}, format='json').status_code, 400)

    def test_reusing_request_id_with_different_payload_is_rejected(self):
        self.client.post(self.url, self.payload, format='json')
        self.assertEqual(self.client.post(self.url, {**self.payload, 'quantity': 1}, format='json').status_code, 400)

    def test_other_owner_and_anonymous_are_blocked(self):
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.post(self.url, self.payload, format='json').status_code, 404)
        self.client.force_authenticate(None)
        for path in ('history/', 'summary/'):
            self.assertEqual(self.client.get('/api/inventory/' + path).status_code, 401)
        self.assertEqual(self.client.post(self.url, self.payload, format='json').status_code, 401)

    def test_purchase_and_removal_are_recorded_separately(self):
        result = self.client.post('/api/inventory/items/', {'name': 'Eggs', 'category': 'Eggs', 'quantity': 4, 'purchase_date': '2026-12-01'}, format='json')
        self.assertEqual(result.status_code, 201)
        self.client.delete(f"/api/inventory/items/{result.data['id']}/")
        self.assertEqual(set(GroceryEvent.objects.values_list('kind', flat=True)), {'purchased', 'removed'})

    @patch('inventory.history_views.django_timezone.now', return_value=datetime(2026, 12, 2, 12, tzinfo=timezone.utc))
    def test_summary_boundaries_and_owner_isolation(self, now):
        self.event('tossed', 2, '2026-11-26T00:00:00')
        self.event('used', 6, '2026-12-02T23:59:59')
        self.event('purchased', 10, '2026-12-01T00:00:00')
        self.event('tossed', 4, '2026-11-25T23:59:59')
        self.event('tossed', 900, '2026-12-03T00:00:00')
        self.event('tossed', 700, '2026-12-01T00:00:00', self.other)
        data = self.client.get('/api/inventory/summary/?period=week').data
        self.assertEqual((data['tossed'], data['used'], data['purchased']), (2, 6, 10))
        self.assertEqual(data['wasted_share'], 25)
        self.assertEqual(data['change'], -50)
        self.assertEqual(data['waste'], [['Dairy', 100]])
        self.assertEqual(self.client.get('/api/inventory/summary/?period=invalid').status_code, 400)

    def test_history_pagination_and_account_delete_cascade(self):
        for _ in range(27):
            GroceryEvent.record(self.item, 'used', 1)
        other_event = self.event('tossed', 1, '2026-12-01T00:00:00', self.other)
        first = self.client.get('/api/inventory/history/').data
        self.assertEqual(first['count'], 27)
        self.assertEqual(len(first['results']), 25)
        self.assertEqual(len(self.client.get('/api/inventory/history/?page=2').data['results']), 2)
        self.user.delete()
        self.assertEqual(list(GroceryEvent.objects.values_list('pk', flat=True)), [other_event.pk])

    def test_empty_summary_has_no_made_up_percentages(self):
        data = self.client.get('/api/inventory/summary/').data
        self.assertFalse(data['has_history'])
        self.assertIsNone(data['change'])
        self.assertIsNone(data['wasted_share'])

    @patch('shopping.views.make_shopping_list', return_value=[])
    def test_shopping_uses_only_own_outcomes_even_with_empty_inventory(self, generate):
        GroceryEvent.record(self.item, 'tossed', 2)
        self.event('used', 8, '2026-12-01T00:00:00', self.other)
        self.item.delete()
        response = self.client.post('/api/shopping/generate/', {}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data['history_available'])
        history, names = generate.call_args.args
        self.assertEqual(names, [])
        self.assertEqual(len(history), 1)
        self.assertEqual(history[0]['quantity'], 2)
        self.assertEqual(history[0]['outcome'], 'tossed')
