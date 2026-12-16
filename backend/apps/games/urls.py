from django.urls import path
from rest_framework.routers import SimpleRouter

from . import views

router = SimpleRouter()
router.register("games", views.GameViewSet, basename="game")

urlpatterns = [
    path("imports/preview/", views.ImportPreviewView.as_view(), name="import-preview"),
    path("imports/<uuid:import_id>/commit/", views.ImportCommitView.as_view(), name="import-commit"),
    *router.urls,
]
