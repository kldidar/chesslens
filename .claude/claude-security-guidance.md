# ChessLens: rules for security reviews

- A view fetches a private object with `apps.common.permissions.owned_or_404`, or from a queryset filtered by
  owner. Another user's object answers 404, never 403.
- A public share (`apps/sharing`) returns only its allow-listed fields: no email, no comments or NAGs, no ids of
  other objects.
- PGN is text for the parser in `apps/games/pgn.py`. It is never executed, and an uploaded file name is never a
  storage path.
- Stockfish and FFmpeg run in Celery workers with argument lists, never through a shell or inside a request.
- Keys come from environment variables. No secret may reach the browser bundle, a log or an API answer.
- Text from a language model is untrusted until the coach's validator accepts it.
