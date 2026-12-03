from datetime import datetime, time, timedelta, timezone
from django.db.models import Sum
from django.utils import timezone as django_timezone
from rest_framework.response import Response
from rest_framework.exceptions import ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.authentication import SessionAuthentication
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from accounts.authentication import SupabaseAuthentication
from .models import GroceryEvent

PERIOD_DAYS = {"week": 7, "month": 30, "quarter": 90, "year": 365}

class HistoryPagination(PageNumberPagination):
    page_size = 25

@method_decorator(never_cache, name="dispatch")
class HistoryView(APIView):
    authentication_classes = (SupabaseAuthentication, SessionAuthentication)
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        events = GroceryEvent.objects.filter(user=request.user)
        paginator = HistoryPagination()
        page = paginator.paginate_queryset(events, request)
        return paginator.get_paginated_response([{
            "id": e.pk, "name": e.name, "category": e.category, "quantity": e.quantity,
            "outcome": e.kind, "purchase_date": e.purchase_date, "occurred_at": e.occurred_at,
        } for e in page])

class HistorySummaryView(HistoryView):
    def get(self, request):
        period = request.query_params.get("period", "month")
        if period not in PERIOD_DAYS:
            raise ValidationError({"period": "Choose week, month, quarter, or year."})
        end = datetime.combine(django_timezone.now().astimezone(timezone.utc).date() + timedelta(days=1), time.min, tzinfo=timezone.utc)
        start = end - timedelta(days=PERIOD_DAYS[period])
        events = GroceryEvent.objects.filter(user=request.user)
        current = events.filter(occurred_at__gte=start, occurred_at__lt=end)
        totals = {row["kind"]: row["total"] for row in current.values("kind").annotate(total=Sum("quantity"))}
        used, tossed = totals.get("used", 0), totals.get("tossed", 0)
        previous = events.filter(kind="tossed", occurred_at__gte=start - (end-start), occurred_at__lt=start).aggregate(total=Sum("quantity"))["total"] or 0

        def breakdown(kind, field):
            rows = list(current.filter(kind=kind).values(field).annotate(total=Sum("quantity")).order_by("-total", field))
            total = sum(row["total"] for row in rows)
            return [[row[field], round(row["total"] * 100 / total, 1)] for row in rows] if total else []

        frequent = list(current.filter(kind="purchased").values("name").annotate(total=Sum("quantity")).order_by("-total", "name")[:5])
        return Response({"period": period, "timezone": "UTC", "start": start, "end": end,
            "used": used, "tossed": tossed, "purchased": totals.get("purchased", 0),
            "wasted_share": round(tossed * 100 / (used + tossed), 1) if used + tossed else None,
            "change": round((tossed - previous) * 100 / previous, 1) if previous else None,
            "waste": breakdown("tossed", "category"), "bought": breakdown("purchased", "category"),
            "frequent": [[row["name"], row["total"]] for row in frequent],
            "has_history": current.exists()})
