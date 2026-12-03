from rest_framework.response import Response
from inventory.models import GroceryEvent

from grocery_buddy.ai import InvalidAIResponse
from grocery_buddy.ai_views import GenerationView

from .serializers import ShoppingSuggestionSerializer
from .services.shopping_list_maker import make_shopping_list

# Handles shopping suggestion requests.
class GenerateShoppingView(GenerationView):
    def post(self, request):
        names = [item.name for item in self.inventory(request, allow_empty=True)]
        history = [{"name": e.name, "category": e.category, "quantity": e.quantity,
                    "purchase_date": e.purchase_date.isoformat(), "finished_date": e.occurred_at.date().isoformat(), "outcome": e.kind}
                   for e in GroceryEvent.objects.filter(user=request.user, kind__in=["used", "tossed"]).order_by("-occurred_at", "-id")[:100]]
        if not names and not history:
            from rest_framework.exceptions import ValidationError
            raise ValidationError("Add groceries or record outcomes before requesting suggestions.")
        result = make_shopping_list(history, names)
        if not isinstance(result, list) or len(result) > 20:
            raise InvalidAIResponse()
        serializer = ShoppingSuggestionSerializer(data=result, many=True)
        if not serializer.is_valid():
            raise InvalidAIResponse()
        current = {name.strip().casefold() for name in names}
        seen = set()
        suggestions = []
        for item in serializer.validated_data:
            key = item["name"].casefold()
            if key not in current and key not in seen:
                suggestions.append(item)
                seen.add(key)
        return Response({
            "items": suggestions,
            "history_available": bool(history),
            "detail": "Suggestions use your inventory and recorded outcomes." if history else "Suggestions use current inventory; no Used/Tossed history has been recorded yet.",
        })
