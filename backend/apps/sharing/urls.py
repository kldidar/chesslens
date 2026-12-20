from django.urls import path

from . import views

urlpatterns = [
    path("shares/", views.ShareListView.as_view(), name="shares"),
    path("shares/<uuid:share_id>/", views.ShareDetailView.as_view(), name="share-detail"),
    path("public/shares/<str:token>/", views.PublicShareView.as_view(), name="public-share"),
    path("public/shares/<str:token>/video/", views.public_share_video, name="public-share-video"),
]
