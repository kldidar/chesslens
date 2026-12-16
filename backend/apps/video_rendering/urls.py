from django.urls import path

from . import views

urlpatterns = [
    path("analyses/<uuid:run_id>/videos/", views.AnalysisVideosView.as_view(), name="analysis-videos"),
    path("analyses/<uuid:run_id>/videos/plan/", views.VideoPlanView.as_view(), name="analysis-video-plan"),
    path("videos/", views.VideoListView.as_view(), name="videos"),
    path("videos/<uuid:video_id>/", views.VideoDetailView.as_view(), name="video-detail"),
    path("videos/<uuid:video_id>/cancel/", views.VideoCancelView.as_view(), name="video-cancel"),
    path("videos/<uuid:video_id>/file/", views.video_file, name="video-file"),
]
