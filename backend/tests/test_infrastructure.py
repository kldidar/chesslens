"""Local services, the Compose stack and CI stay as ADR-0018 describes them.

These files are configuration, so nothing else notices when one drifts: a worker that loses its health
check, an image pulled from Docker Hub again, a check that CI runs and developers do not (or the reverse).
"""

from __future__ import annotations

import re
import subprocess
from pathlib import Path
from typing import Any

import pytest
import yaml
from celery.beat import PersistentScheduler
from django.conf import settings

from apps.chess_analysis.engine import MIN_STOCKFISH
from config.celery import HeartbeatScheduler
from config.celery import app as celery_app

ROOT: Path = settings.REPO_ROOT


def load(name: str) -> dict[str, Any]:
    data: dict[str, Any] = yaml.safe_load((ROOT / name).read_text(encoding="utf-8"))
    return data


STACK = load("docker-compose.yml")
DEV = load("docker-compose.dev.yml")
CI = load(".github/workflows/ci.yml")
DOCKERFILE = (ROOT / "backend" / "Dockerfile").read_text(encoding="utf-8")
CHECK_SCRIPT = (ROOT / "scripts" / "check.sh").read_text(encoding="utf-8")


def env_template() -> dict[str, str]:
    lines = (ROOT / ".env.example").read_text(encoding="utf-8").splitlines()
    return dict(line.split("=", 1) for line in lines if line and not line.startswith("#"))


# -- the full stack -----------------------------------------------------------------------------------------
def test_every_long_running_service_has_a_health_check() -> None:
    for name, service in STACK["services"].items():
        if name == "migrate":  # runs once; web waits for it to finish
            continue
        check = service.get("healthcheck")
        if name == "web":  # the image's HEALTHCHECK
            assert check is None, "web keeps the image's health check"
            assert "HEALTHCHECK" in DOCKERFILE and "/api/health/live/" in DOCKERFILE
            continue
        assert check and not check.get("disable") and check.get("test"), f"{name} has no working health check"


def test_each_worker_pings_its_own_node_name() -> None:
    workers = {name: s for name, s in STACK["services"].items() if "worker" in s.get("command", [])}
    assert set(workers) == {"worker-analysis", "worker-ai", "worker-video"}
    for name, service in workers.items():
        command = service["command"]
        node = command[command.index("-n") + 1].removesuffix("@%h")
        test = " ".join(service["healthcheck"]["test"])
        assert f"inspect ping --destination {node}@$$HOSTNAME" in test, name


def test_analysis_workers_take_their_size_from_the_engine_limit() -> None:
    """A number of its own would let a worker have processes that never get an engine (ADR-0023)."""
    assert "-c" not in STACK["services"]["worker-analysis"]["command"]
    dev = (ROOT / "scripts" / "dev.sh").read_text(encoding="utf-8").replace("\\\n", " ")
    workers = [line for line in dev.splitlines() if "celery -A config worker" in line and "analysis" in line]
    assert len(workers) == 1 and " -c " not in workers[0]


def test_beat_is_judged_by_the_heartbeat_it_writes() -> None:
    heartbeat = STACK["x-backend"]["environment"]["BEAT_HEARTBEAT_FILE"]
    test = " ".join(STACK["services"]["beat"]["healthcheck"]["test"])
    assert heartbeat in test
    limit = int(re.search(r"> (\d+)\)", test).group(1))  # type: ignore[union-attr]
    # Beat passes through its loop at least this often; allow two missed passes before calling it stuck.
    assert limit >= 2 * settings.CELERY_BEAT_MAX_LOOP_INTERVAL


def test_images_name_their_registry() -> None:
    """An image without a registry host comes from Docker Hub, which CI runners and some networks cannot use."""
    references = [s["image"] for f in (STACK, DEV) for s in f["services"].values() if "image" in s]
    references += re.findall(r"^FROM (\S+)", DOCKERFILE, flags=re.MULTILINE)
    references += [r for r in re.findall(r"COPY --from=(\S+)", DOCKERFILE) if "/" in r]
    local = {"chesslens-backend:local"}
    for reference in set(references) - local:
        host = reference.split("/", 1)[0]
        assert "." in host and host != "docker.io", f"{reference} would be pulled from Docker Hub"


# -- local services ------------------------------------------------------------------------------------------
@pytest.mark.parametrize("name", ["postgres", "redis"])
def test_local_services_are_the_stacks(name: str) -> None:
    for key in ("image", "command", "environment", "healthcheck"):
        assert DEV["services"][name].get(key) == STACK["services"][name].get(key), f"{name}.{key} differs"


def test_local_services_listen_on_this_machine_only() -> None:
    for name, service in DEV["services"].items():
        for port in service.get("ports", []):
            assert port.startswith("127.0.0.1:"), f"{name} publishes {port} beyond this machine"


def test_the_template_ci_and_local_services_agree_on_addresses() -> None:
    template = env_template()
    published = " ".join(p for s in DEV["services"].values() for p in s["ports"])
    assert "${PGPORT:-5433}" in published and "${REDIS_PORT:-6380}" in published
    assert ":5433/" in template["DATABASE_URL"] and ":6380/" in template["REDIS_URL"]
    backend_env = CI["jobs"]["backend"]["env"]
    assert backend_env["DATABASE_URL"] == template["DATABASE_URL"]
    assert backend_env["REDIS_URL"] == template["REDIS_URL"]


# -- CI ------------------------------------------------------------------------------------------------------
def steps(job: str) -> list[dict[str, Any]]:
    job_steps: list[dict[str, Any]] = CI["jobs"][job]["steps"]
    return job_steps


@pytest.mark.parametrize("job", ["backend", "frontend"])
def test_ci_runs_the_developers_check_script(job: str) -> None:
    runs = [step.get("run", "") for step in steps(job)]
    assert runs[-1] == f"scripts/check.sh {job}"
    direct = re.compile(r"\b(pytest|ruff|mypy|bandit|vitest|eslint|prettier|npm (test|run|audit))\b")
    assert not [run for run in runs[:-1] if direct.search(run)], "checks belong in scripts/check.sh"


@pytest.mark.parametrize(
    "check",
    [
        "uv lock --check", "ruff check", "mypy", "makemigrations --check", "pytest", "bandit",
        "tools/license_gate.py", "tools/pip_audit_gate.py",
        "typecheck", "npm run --silent lint", "format:check", "npm test", "npm run --silent build",
        "third-party-licenses.txt", "npm audit --audit-level=high --omit=dev",
    ],
)
def test_the_check_script_keeps_every_check(check: str) -> None:
    assert check in CHECK_SCRIPT


def test_backend_ci_starts_services_the_way_developers_do() -> None:
    runs = [step.get("run", "") for step in steps("backend")]
    assert "scripts/dev-services.sh start" in runs
    assert "services" not in CI["jobs"]["backend"]


def test_the_stack_job_pulls_with_retries_before_starting() -> None:
    # `compose up` gives up at the registry's first "toomanyrequests"; the script's pull retries.
    runs = [step.get("run", "") for step in steps("docker")]
    pull = next(i for i, run in enumerate(runs) if "scripts/dev-services.sh pull" in run)
    up = next(i for i, run in enumerate(runs) if "docker compose up" in run)
    assert pull < up


def test_one_version_of_python_and_node_everywhere() -> None:
    python = (ROOT / "backend" / ".python-version").read_text(encoding="utf-8").strip()
    node = (ROOT / "frontend" / ".nvmrc").read_text(encoding="utf-8").strip()
    assert f"python:{python}-" in DOCKERFILE and f"node:{node}-" in DOCKERFILE
    setup_node = next(s for s in steps("frontend") if s.get("uses", "").startswith("actions/setup-node"))
    assert setup_node["with"]["node-version-file"] == "frontend/.nvmrc"
    setup_uv = next(s for s in steps("backend") if s.get("uses", "").startswith("astral-sh/setup-uv"))
    assert "python-version" not in setup_uv.get("with", {}), "uv reads backend/.python-version"
    package = (ROOT / "frontend" / "package.json").read_text(encoding="utf-8")
    assert f'"node": ">={node}.' in package


def test_the_image_names_its_engine_version() -> None:
    """Another Stockfish gives other evaluations, so a rebuild must not bring one unnoticed (ADR-0022)."""
    version = re.search(r'"stockfish=(\d+)-', DOCKERFILE)
    assert version and int(version[1]) >= MIN_STOCKFISH
    smoke_test = " ".join(step.get("run", "") for step in CI["jobs"]["docker"]["steps"])
    assert "manage.py check_engine" in smoke_test


def test_shell_scripts_parse() -> None:
    for script in sorted((ROOT / "scripts").glob("*.sh")):
        result = subprocess.run(["bash", "-n", str(script)], capture_output=True, text=True, check=False)  # noqa: S603, S607
        assert result.returncode == 0, f"{script.name}: {result.stderr}"


# -- beat's heartbeat ----------------------------------------------------------------------------------------
def test_beat_uses_the_heartbeat_scheduler() -> None:
    assert celery_app.conf.beat_scheduler == "config.celery:HeartbeatScheduler"
    assert celery_app.conf.beat_max_loop_interval == settings.CELERY_BEAT_MAX_LOOP_INTERVAL


def test_each_pass_of_beat_touches_the_heartbeat(tmp_path: Path, settings: Any, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(PersistentScheduler, "tick", lambda self, *args, **kwargs: 42.0)
    heartbeat = tmp_path / "beat-heartbeat"
    settings.BEAT_HEARTBEAT_FILE = str(heartbeat)
    scheduler = HeartbeatScheduler(app=celery_app, lazy=True, schedule_filename=str(tmp_path / "schedule"))
    assert scheduler.tick() == 42.0  # beat's own answer (seconds until the next pass) is kept
    first = heartbeat.stat().st_mtime_ns
    scheduler.tick()
    assert heartbeat.stat().st_mtime_ns >= first


def test_without_a_heartbeat_file_beat_writes_nothing(tmp_path: Path, settings: Any, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(PersistentScheduler, "tick", lambda self, *args, **kwargs: 5.0)
    monkeypatch.chdir(tmp_path)
    settings.BEAT_HEARTBEAT_FILE = ""
    scheduler = HeartbeatScheduler(app=celery_app, lazy=True, schedule_filename=str(tmp_path / "schedule"))
    assert scheduler.tick() == 5.0
    assert list(tmp_path.iterdir()) == []
