from django.urls import path

from . import views

urlpatterns = [
    path("coach/status/", views.CoachStatusView.as_view(), name="coach-status"),
    path("analyses/<uuid:run_id>/moves/<int:ply>/explanation/", views.MoveExplanationView.as_view(),
         name="move-explanation"),
    path("analyses/<uuid:run_id>/explanations/", views.RunExplanationsView.as_view(), name="run-explanations"),
]
