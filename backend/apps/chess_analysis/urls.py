from django.urls import path

from . import views

urlpatterns = [
    path("analysis/presets/", views.PresetListView.as_view(), name="analysis-presets"),
    path("games/<uuid:game_id>/analyses/", views.GameAnalysesView.as_view(), name="game-analyses"),
    path("analyses/<uuid:run_id>/", views.AnalysisDetailView.as_view(), name="analysis-detail"),
    path("analyses/<uuid:run_id>/cancel/", views.AnalysisCancelView.as_view(), name="analysis-cancel"),
    path("analyses/<uuid:run_id>/report/", views.AnalysisReportView.as_view(), name="analysis-report"),
    path("engine/evaluate/", views.EngineProbeView.as_view(), name="engine-evaluate"),
]
