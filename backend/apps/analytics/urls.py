from django.urls import path

from . import views

urlpatterns = [
    path("analytics/report/", views.PlayerReportView.as_view(), name="analytics-report"),
]
