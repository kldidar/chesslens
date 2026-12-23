"""Dependency-audit gate: pip-audit with documented, self-expiring exceptions.

``pip-audit`` fails on any known vulnerability. Rarely an advisory has no fixed release yet and the
vulnerable code is not reachable from ChessLens; blocking every build until upstream ships a fix
would hide *new* findings behind a permanently red check. This gate keeps the audit strict:

* any finding that is not listed in ``ACCEPTED`` fails the build;
* an accepted finding fails the build as soon as a fixed version exists (upgrade, then remove it);
* an accepted entry that no longer matches any finding fails the build (remove the stale entry).

Every entry must reference its risk-register item in ``docs/RISK_REGISTER.md``.

Usage (from ``backend/``): ``uv run python tools/pip_audit_gate.py``
"""

from __future__ import annotations

import json
import subprocess
import sys
from collections.abc import Mapping
from typing import Any

ACCEPTED: dict[str, str] = {
    # Pillow ImageMath INT32_MIN / -1 crash (GHSA-rr9w-vmjp-9cg9). ChessLens never calls ImageMath and
    # never decodes user-supplied images; no fixed release exists yet. See docs/RISK_REGISTER.md R-03.
    "CVE-2026-137940": "R-03",
}


def evaluate(report: Mapping[str, Any], accepted: Mapping[str, str]) -> tuple[list[str], list[str]]:
    """Return ``(errors, notes)`` for a ``pip-audit --format json`` report."""
    errors: list[str] = []
    notes: list[str] = []
    matched: set[str] = set()
    for dependency in report.get("dependencies", []):
        for vuln in dependency.get("vulns", []):
            label = f"{dependency.get('name')} {dependency.get('version')}: {vuln.get('id')}"
            ids = {vuln.get("id"), *vuln.get("aliases", [])}
            hits = {key for key in accepted if key in ids}
            if not hits:
                errors.append(f"{label} is a new finding and is not an accepted exception.")
                continue
            matched |= hits
            fixes = vuln.get("fix_versions") or []
            if fixes:
                errors.append(f"{label} now has a fix ({', '.join(fixes)}): upgrade and remove the exception.")
            else:
                refs = ", ".join(sorted(accepted[key] for key in hits))
                notes.append(f"{label} accepted until a fix is released (risk register {refs}).")
    for stale in sorted(set(accepted) - matched):
        errors.append(f"Exception {stale} no longer matches any finding: remove it from ACCEPTED.")
    return errors, notes


def main() -> int:
    proc = subprocess.run(
        [sys.executable, "-m", "pip_audit", "--format", "json", "--progress-spinner", "off"],
        capture_output=True,
        text=True,
        check=False,
    )
    if proc.returncode not in (0, 1) or not proc.stdout.strip():
        sys.stderr.write(proc.stderr)
        sys.stderr.write("pip-audit did not produce a report.\n")
        return 2
    errors, notes = evaluate(json.loads(proc.stdout), ACCEPTED)
    for note in notes:
        print(f"accepted: {note}")
    for error in errors:
        print(f"error: {error}", file=sys.stderr)
    if not errors:
        print("Dependency audit passed.")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
