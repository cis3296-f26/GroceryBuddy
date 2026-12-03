from rest_framework import serializers

from .models import GroceryItem


class GroceryItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = GroceryItem
        fields = (
            "id", "name", "quantity", "category", "purchase_date",
            "expiration_date", "storage_location", "unit", "status", "user",
        )
        read_only_fields = ("id", "user")
        # Leave category out to have the matcher pick it from the name.
        extra_kwargs = {"category": {"required": False}}


class FinishSerializer(serializers.Serializer):
    outcome = serializers.ChoiceField(choices=["used", "tossed"])
    quantity = serializers.IntegerField(min_value=1)
    request_id = serializers.UUIDField()

    def to_internal_value(self, data):
        if not isinstance(data, dict) or set(data) - set(self.fields):
            raise serializers.ValidationError({"detail": "Unknown action fields."})
        return super().to_internal_value(data)
