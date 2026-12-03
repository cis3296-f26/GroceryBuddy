from rest_framework import serializers
from .models import GroceryProfile

CHOICES = {
    "goal": ["Eat more balanced meals", "Spend less on groceries", "Save time planning", "Waste less food", "Get inspired in the kitchen"],
    "household": ["Just me", "2 people", "3–4 people", "5 or more people"],
    "diet": ["A bit of everything", "Vegetarian", "Vegan", "Pescatarian", "Flexitarian", "Something else"],
    "allergies": ["None", "Peanuts", "Tree nuts", "Dairy", "Eggs", "Wheat / gluten", "Soy", "Fish / shellfish", "Other"],
    "budget": ["Under $50", "$50–$100", "$100–$150", "$150–$200", "$200+", "I’m figuring that out"],
    "cooking": ["Under 15 minutes", "15–30 minutes", "30–45 minutes", "I enjoy taking my time"],
    "sex": ["Female", "Male", "Intersex", "Prefer not to say"],
}

class ProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = GroceryProfile
        fields = ("answers", "units", "details")

    def to_internal_value(self, data):
        if not isinstance(data, dict) or set(data) - set(self.Meta.fields):
            raise serializers.ValidationError({"detail": "Unknown profile fields."})
        return super().to_internal_value(data)

    def validate(self, attrs):
        answers = attrs.get("answers", self.instance.answers if self.instance else {})
        units = attrs.get("units", self.instance.units if self.instance else {})
        details = attrs.get("details", self.instance.details if self.instance else {})
        if not all(isinstance(v, dict) for v in (answers, units, details)):
            raise serializers.ValidationError("Profile fields must be objects.")
        if set(answers) - (set(CHOICES) | {"name", "dislikes", "age", "height", "weight"}):
            raise serializers.ValidationError("Unknown answer fields.")
        if set(units) - {"height", "weight"} or units.get("height", "cm") not in ("cm", "in") or units.get("weight", "lb") not in ("lb", "kg"):
            raise serializers.ValidationError("Invalid measurement units.")
        if set(details) - {"diet", "allergies"} or any(not isinstance(v, str) or len(v) > 1000 for v in details.values()):
            raise serializers.ValidationError("Invalid additional details.")
        for key, value in answers.items():
            if key in ("goal", "allergies"):
                if not isinstance(value, list) or any(not isinstance(v, str) or v not in CHOICES[key] for v in value) or len(value) != len(set(value)):
                    raise serializers.ValidationError({key: "Invalid selections."})
                if key == "allergies" and "None" in value and len(value) > 1:
                    raise serializers.ValidationError({key: "None cannot be combined with allergies."})
            elif not isinstance(value, str) or len(value) > 1000:
                raise serializers.ValidationError({key: "Expected text up to 1000 characters."})
            elif key in CHOICES and value and value not in CHOICES[key]:
                raise serializers.ValidationError({key: "Invalid selection."})
        ranges = {"age": (1,120), "height": (36,96) if units.get("height") == "in" else (90,245), "weight": (27,320) if units.get("weight") == "kg" else (60,700)}
        for key, (low, high) in ranges.items():
            if answers.get(key):
                try:
                    valid = low <= float(answers[key]) <= high
                except ValueError:
                    valid = False
                if not valid:
                    raise serializers.ValidationError({key: "Measurement is out of range."})
        if answers.get("diet") == "Something else" and not details.get("diet", "").strip():
            raise serializers.ValidationError({"diet": "Additional details required."})
        if "Other" in answers.get("allergies", []) and not details.get("allergies", "").strip():
            raise serializers.ValidationError({"allergies": "Additional details required."})
        return attrs
