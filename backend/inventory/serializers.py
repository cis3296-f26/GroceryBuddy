from rest_framework import serializers

from .models import GroceryItem
from .services.expiration import get_use_by_date, load_food_types


class GroceryItemSerializer(serializers.ModelSerializer):
    # The package date if there is one, otherwise the shelf-life estimate.
    # expiration_date stays as typed, so editing never saves an estimate.
    use_by_date = serializers.SerializerMethodField()
    is_estimate = serializers.SerializerMethodField()

    class Meta:
        model = GroceryItem
        fields = (
            "id", "name", "quantity", "category", "purchase_date",
            "expiration_date", "storage_location", "unit", "status", "user",
            "use_by_date", "is_estimate",
        )
        read_only_fields = ("id", "user")
        # Leave category out to have the matcher pick it from the name.
        extra_kwargs = {"category": {"required": False}}

    def _use_by(self, item):
        if "foods" not in self.context:
            self.context["foods"] = load_food_types()
        return get_use_by_date(item, self.context["foods"])

    def get_use_by_date(self, item):
        date = self._use_by(item)[0]
        return date.isoformat() if date else None

    def get_is_estimate(self, item):
        return self._use_by(item)[1]


class FinishSerializer(serializers.Serializer):
    outcome = serializers.ChoiceField(choices=["used", "tossed"])
    quantity = serializers.IntegerField(min_value=1)
    request_id = serializers.UUIDField()

    def to_internal_value(self, data):
        if not isinstance(data, dict) or set(data) - set(self.fields):
            raise serializers.ValidationError({"detail": "Unknown action fields."})
        return super().to_internal_value(data)
