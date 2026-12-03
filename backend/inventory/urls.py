from rest_framework.routers import DefaultRouter
from django.urls import path
from .history_views import HistoryView, HistorySummaryView

from .views import GroceryItemViewSet

router = DefaultRouter()
router.register("items", GroceryItemViewSet, basename="groceryitem")
urlpatterns = [path("history/", HistoryView.as_view()), path("summary/", HistorySummaryView.as_view())] + router.urls
