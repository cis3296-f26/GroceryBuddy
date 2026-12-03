from rest_framework.permissions import IsAuthenticated
from rest_framework.authentication import SessionAuthentication
from rest_framework.viewsets import ModelViewSet
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache

from accounts.authentication import SupabaseAuthentication

from django.db import transaction, IntegrityError
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.exceptions import ValidationError, NotFound
from .models import GroceryItem, GroceryEvent
from .serializers import GroceryItemSerializer, FinishSerializer
from .services.signature_matcher import match_food


@method_decorator(never_cache, name="dispatch")
class GroceryItemViewSet(ModelViewSet):
    serializer_class = GroceryItemSerializer
    permission_classes = (IsAuthenticated,)
    authentication_classes = (SupabaseAuthentication, SessionAuthentication)
    # Session authentication supports the browsable API and enforces CSRF on writes.
    http_method_names = ["get", "post", "put", "patch", "delete", "head", "options"]

    def get_queryset(self):
        queryset = GroceryItem.objects.filter(user=self.request.user).order_by("id")
        return queryset.select_for_update() if self.action in ("update", "partial_update") else queryset

    @transaction.atomic
    def update(self, request, *args, **kwargs):
        # Serialize corrections against simultaneous Used/Tossed deductions.
        return super().update(request, *args, **kwargs)

    def perform_create(self, serializer):
        data = serializer.validated_data
        category = data.get("category") or match_food(data["name"])
        with transaction.atomic():
            item = serializer.save(user=self.request.user, category=category)
            GroceryEvent.record(item, "purchased")

    def perform_destroy(self, instance):
        # Removing an entry is a correction, never evidence of food waste.
        with transaction.atomic():
            item = self.get_queryset().select_for_update().get(pk=instance.pk)
            GroceryEvent.record(item, "removed")
            item.delete()

    @action(detail=True, methods=["post"])
    def finish(self, request, pk=None):
        serializer = FinishSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        def previous_result():
            previous = GroceryEvent.objects.filter(user=request.user, request_id=data["request_id"]).first()
            if previous:
                if (str(previous.source_item_id) != str(pk) or previous.kind != data["outcome"] or previous.quantity != data["quantity"]):
                    raise ValidationError("This request ID was already used for a different action.")
                return Response({"event_id": previous.pk, "replayed": True})
            return None

        try:
            with transaction.atomic():
                previous = previous_result()
                if previous is not None:
                    return previous
                item = self.get_queryset().select_for_update().filter(pk=pk).first()
                if item is None:
                    raise NotFound()
                previous = previous_result()
                if previous is not None:
                    return previous
                if data["quantity"] > item.quantity:
                    raise ValidationError({"quantity": "Cannot exceed the remaining quantity."})
                event = GroceryEvent.record(item, data["outcome"], data["quantity"], data["request_id"])
                item.quantity -= data["quantity"]
                item.save(update_fields=["quantity"])
                return Response({"event_id": event.pk, "replayed": False})
        except IntegrityError:
            previous = previous_result()
            if previous is not None:
                return previous
            raise
