from django.contrib import admin
from django.urls import include, path, re_path

from apps.common.spa import spa_index

api_patterns = [
    path("health/", include("apps.common.urls")),
    path("auth/", include("apps.users.urls")),
    path("", include("apps.games.urls")),
    path("", include("apps.chess_analysis.urls")),
    path("", include("apps.ai_coach.urls")),
    path("", include("apps.video_rendering.urls")),
    path("", include("apps.analytics.urls")),
    path("", include("apps.sharing.urls")),
]

urlpatterns = [
    path("api/", include(api_patterns)),
    path("django-admin/", admin.site.urls),
    # Everything else is a client-side route of the SPA (built frontend served by WhiteNoise).
    re_path(r"^(?!api/|django-admin/|static/).*$", spa_index, name="spa"),
]

handler404 = "apps.common.exceptions.handler404"
handler500 = "apps.common.exceptions.handler500"
