# Environment configuration (`.env`)

ChessLens reads its configuration from environment variables. For convenience they can live in a `.env`
file in the repository root:

* **Local development**: `backend/config/settings.py` loads `.env` at startup. Variables already set in
  your shell take precedence.
* **Docker Compose**: `docker-compose.yml` passes `.env` into every backend container (`env_file`). It then
  overrides the values that must differ inside Docker:
  - `DJANGO_DEBUG=false`
  - the database and Redis addresses of the `postgres` and `redis` services.

`.env` is listed in `.gitignore` and `.dockerignore`. It is never committed and never copied into an
image.

## Creating `.env`

`scripts/setup.sh` creates it ([development.md](development.md)). By hand:

```bash
cp .env.example .env
chmod 600 .env                                   # readable by you only
python3 -c "import secrets; print(secrets.token_urlsafe(50))"   # paste as DJANGO_SECRET_KEY
```

The template's values work for local development as they are; `DJANGO_SECRET_KEY` may stay empty there,
because debug mode uses a built-in key. Docker Compose refuses to start without a real key, and production
must have one. With `DJANGO_DEBUG=false`, a key that starts with `change-me`, `dev-insecure-` or
`django-insecure-` stops the process: anyone can read those (ADR-0018).

## File format rules

* Write one `NAME=value` per line, without spaces around `=`.
* **Put comments on their own line.** `X=1  # note` sets `X` to the literal `1  # note` (django-environ does
  not strip inline comments). `tests/test_env_example.py` enforces this for the template.
* Don't put quotes around values unless the value itself contains spaces.
* A line starting with `#` is ignored. To enable an optional setting, remove the leading `# `.
* After changing `.env`, restart what reads it: the backend server and **all Celery workers**. With Docker,
  run `docker compose up -d`, which recreates the containers.

## Variables

### Django and security

| Variable | Default | Notes |
|---|---|---|
| `DJANGO_DEBUG` | `false` | `true` only for local development: detailed errors, dev fallbacks. Ignored in Docker, which is always `false`. |
| `DJANGO_SECRET_KEY` | (none) | **Required** when debug is off. Long and random, unique per deployment. Changing it logs everyone out. |
| `DJANGO_ALLOWED_HOSTS` | `localhost,127.0.0.1` in debug | **Required** when debug is off: the settings refuse to load without it (Day 06). Comma-separated host names the site is served under, e.g. `chesslens.example.com`. |
| `CSRF_TRUSTED_ORIGINS` | Vite dev origins in debug | Full origins (`https://chesslens.example.com`) allowed to send forms or API writes. |
| `SECURE_COOKIES` | `not DEBUG` | Session and CSRF cookies only over HTTPS. Set `false` for plain-HTTP local Docker; `true` in production. When `true`, the session cookie is named `__Host-sessionid`, which browsers refuse to accept from another subdomain (ADR-0013). |
| `SECURE_SSL_REDIRECT` | `false` | Redirect HTTP to HTTPS (production behind TLS). |
| `SECURE_HSTS_SECONDS` | `0` | HSTS max-age. Enable (e.g. `31536000`) only once HTTPS works everywhere. |
| `TRUST_X_FORWARDED_PROTO` | `false` | `true` only behind a reverse proxy that sets `X-Forwarded-Proto`. |
| `TRUSTED_PROXY_COUNT` | `0` | How many reverse proxies in front of Django append to `X-Forwarded-For`. Rate limits identify a client by this address. With `0` they use the connecting address and ignore the header, which any client can forge. Set `1` behind one proxy (nginx, a load balancer), never more than you really have. Docker Compose serves gunicorn directly: keep `0`. |
| `CORS_ALLOWED_ORIGINS` | empty | Not needed: the SPA is same-origin. Leave empty. |
| `LOG_LEVEL` | `INFO` | `DEBUG`, `INFO`, `WARNING` or `ERROR`. |
| `LOG_FORMAT` | `plain` | `plain` or `json` (one JSON object per line, for log collectors). Any other value stops startup with a clear error. Secrets are redacted in both. |

### Data stores

| Variable | Default | Notes |
|---|---|---|
| `DATABASE_URL` | `postgres://chesslens@127.0.0.1:5433/chesslens` | PostgreSQL. `scripts/dev-services.sh` listens there; the template adds the password its Docker services need (the rootless runtime ignores it). The Docker stack sets its own. |
| `DB_CONN_MAX_AGE` | `60` | Seconds a DB connection is reused. |
| `REDIS_URL` | `redis://127.0.0.1:6380/0` | Celery broker. The Docker stack sets its own. |
| `CACHE_URL` | `REDIS_URL` with database `/1` | Cache for rate limits and engine probes. Set only to use a different Redis. |
| `CELERY_BROKER_URL` | `REDIS_URL` | Only if the broker differs from `REDIS_URL`. |
| `PRIVATE_MEDIA_ROOT` | `var/media` | Where rendered videos are stored. Never served publicly. |

### Chess engine

| Variable | Default | Notes |
|---|---|---|
| `STOCKFISH_PATH` | auto-detected | Path to the Stockfish binary, version 16 or later (ADR-0022). Docker sets `/usr/games/stockfish`. Check it with `manage.py check_engine`. |
| `ENGINE_THREADS` / `ENGINE_HASH_MB` | `1` / `64` | Per engine process. Each analysis worker process runs its own engine. Both must be positive and within what the engine accepts; otherwise analysis fails with the reason in the log. |
| `ENGINE_MAX_PROCESSES` | `2` | Engines on this machine at the same time, and the processes of an analysis worker started without `-c` (ADR-0023). Each needs a processor core per thread and about 250 MB plus its hash; in Docker raise the limits of `worker-analysis` with it. |
| `ENGINE_STARTUP_TIMEOUT` | `10.0` | Seconds the engine has to answer when it starts. |
| `ENGINE_MAX_SECONDS_PER_POSITION` | `3.0` | Hard time cap per analysed position. |
| `ENGINE_PROBE_DEPTH` / `ENGINE_PROBE_MULTIPV` | `16` / `3` | Live probes while exploring a position. |
| `ANALYSIS_DEFAULT_PRESET` | `standard` | `quick`, `standard` or `deep`. |
| `ANALYSIS_PRESET_OVERRIDES` | empty | E.g. `quick:depth=10;deep:depth=22,multipv=3`. Used by fast E2E runs. |
| `ANALYSIS_MAX_PLIES` | `600` | Longest game that can be analysed. |
| `CLASSIFY_*` | see the methodology document | Move-classification thresholds. See `docs/chess-evaluation-methodology.md` before changing them. |

### AI coach (optional)

Without a key the coach still works. It produces engine-based explanations and makes no external calls.

| Variable | Default | Notes |
|---|---|---|
| `AI_PROVIDER` | `none` | `none`, `anthropic` or `openai` (any OpenAI-compatible chat-completions API). |
| `ANTHROPIC_API_KEY` | empty | Needed for `anthropic`. |
| `OPENAI_API_KEY` / `OPENAI_BASE_URL` | empty / OpenAI | Needed for `openai`. The base URL can point at another compatible service. |
| `AI_MODEL` | `claude-opus-5-5` for anthropic | **Required** for `openai`. |
| `AI_EFFORT` | `medium` | Anthropic only: `low`, `medium`, `high`, `xhigh` or `max`. Higher means slower and more expensive. |
| `AI_TIMEOUT_SECONDS` / `AI_MAX_OUTPUT_TOKENS` | `120` / `16000` | Per request. |
| `AI_MAX_ATTEMPTS` | `2` | Drafts tried, with validator feedback, before falling back to the engine-based text. |

To enable Claude:

```bash
AI_PROVIDER=anthropic
ANTHROPIC_API_KEY=<your key from https://console.anthropic.com/settings/keys>
```

Then restart the backend and the `ai` worker. The coach card shows the provider in use. AI text is shown as
"checked against Stockfish" only after it passes validation.

### Video

| Variable | Default | Notes |
|---|---|---|
| `VIDEO_FPS` | `30` | Output frame rate. |
| `VIDEO_MAX_DURATION_SECONDS` | `240` | Server cap on video length. |
| `VIDEO_RETENTION_DAYS` | `30` | How long rendered files are kept. |
| `VIDEO_MAX_ACTIVE_PER_USER` | `2` | Concurrent queued or rendering videos per user. |
| `FFMPEG_PATH` | bundled binary | A system FFmpeg with libx264, if you prefer it. |

### Email and password reset (optional)

Email has one use: password-reset links (ADR-0013). Without `EMAIL_URL`, the app works normally and
password reset answers that it is not set up on this server; an administrator can still set a password
with `python manage.py changepassword <email>`.

| Variable | Default | Notes |
|---|---|---|
| `EMAIL_URL` | `consolemail://` in debug, empty otherwise | The mail server as a URL: `smtp+tls://user:password@smtp.example.com:587` (STARTTLS) or `smtp+ssl://…:465`. Percent-encode special characters in the password (`@` is `%40`). `consolemail://` prints emails to the worker's log, for development only (the link in it is a live credential). `filemail:////absolute/folder` writes each email to a file; the E2E recovery test uses it. |
| `DEFAULT_FROM_EMAIL` | `ChessLens <no-reply@localhost>` in debug | The sender. **Required** in production when `EMAIL_URL` is set. |
| `PUBLIC_BASE_URL` | `http://localhost:5173` in debug | The site's address, used in emailed links, e.g. `https://chesslens.example.com`. Never taken from the request's `Host` header. **Required** in production when `EMAIL_URL` is set. |
| `PASSWORD_RESET_EMAILS_PER_HOUR` | `3` | Reset emails one address can receive per hour. Further requests get the same answer and send nothing. |

The email is sent by the Celery worker that serves the `default` queue, so set these variables for the
workers as well as for the web server.

### Limits and rate limits

| Variable | Default |
|---|---|
| `PGN_MAX_UPLOAD_BYTES` / `PGN_MAX_GAMES_PER_IMPORT` | `1000000` / `50` |
| `THROTTLE_ANON` / `THROTTLE_USER` / `THROTTLE_AUTH` | `120/min` / `1200/min` / `20/min` |
| `THROTTLE_PGN_IMPORT` / `THROTTLE_ANALYSIS` | `60/hour` / `60/hour` |
| `THROTTLE_AI` / `THROTTLE_ENGINE_PROBE` / `THROTTLE_VIDEO` | `200/hour` / `600/hour` / `30/hour` |
| `THROTTLE_PUBLIC_SHARE` (per IP, public shared-game pages) | `120/min` |
| `LOGIN_FAILURE_LIMIT` / `LOGIN_FAILURE_WINDOW_SECONDS` | `10` / `900`: failed sign-ins for one email address, from any client, before sign-in for it pauses until the window ends |
| `JOB_STALE_AFTER_SECONDS` | `900` (a job with no heartbeat for this long is retried once, then failed) |
| `BEAT_HEARTBEAT_FILE` | empty: no file. The Docker stack sets `/tmp/beat-heartbeat`; beat touches it at least once a minute and the container's health check reads its age (ADR-0018) |

## Keeping secrets safe

* **Never commit `.env`**, and never paste keys into issues, chats, screenshots or logs. Before every
  commit, check that `git status` does not list `.env`.
* Give each environment its own `DJANGO_SECRET_KEY` and API keys.
* If a key leaks, revoke it at the provider immediately, create a new one and restart the services.
  Deleting it from git history is not enough.
* In production, prefer the platform's secret store (for example GitHub Actions secrets or the hosting
  provider's environment settings) over a file on disk.

## Production checklist

```bash
DJANGO_DEBUG=false
DJANGO_SECRET_KEY=<new random value>
DJANGO_ALLOWED_HOSTS=chesslens.example.com
CSRF_TRUSTED_ORIGINS=https://chesslens.example.com
SECURE_COOKIES=true
SECURE_SSL_REDIRECT=true
# only behind a TLS-terminating proxy:
TRUST_X_FORWARDED_PROTO=true
# after HTTPS is confirmed working:
SECURE_HSTS_SECONDS=31536000
LOG_FORMAT=json
# behind one reverse proxy that sets X-Forwarded-For (keep 0 without a proxy):
TRUSTED_PROXY_COUNT=1
# optional, for password reset by email:
EMAIL_URL=smtp+tls://user:password@smtp.example.com:587
DEFAULT_FROM_EMAIL=ChessLens <no-reply@chesslens.example.com>
PUBLIC_BASE_URL=https://chesslens.example.com
```

Also replace the compose file's built-in PostgreSQL password, or use a managed database via `DATABASE_URL`.
