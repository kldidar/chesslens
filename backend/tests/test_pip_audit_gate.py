"""The dependency-audit gate stays strict: only documented, still-unfixed advisories may pass."""

from tools.pip_audit_gate import ACCEPTED, evaluate


def _report(*vulns: dict[str, object], name: str = "pillow", version: str = "13.0.0") -> dict[str, object]:
    return {"dependencies": [{"name": name, "version": version, "vulns": list(vulns)}], "fixes": []}


def test_clean_report_passes_only_when_no_exception_is_listed() -> None:
    assert evaluate({"dependencies": [{"name": "django", "version": "6.0", "vulns": []}]}, {}) == ([], [])


def test_new_finding_fails() -> None:
    errors, _ = evaluate(_report({"id": "CVE-2099-0001", "fix_versions": [], "aliases": []}), {})
    assert errors == ["pillow 13.0.0: CVE-2099-0001 is a new finding and is not an accepted exception."]


def test_accepted_unfixed_finding_passes_with_a_note() -> None:
    report = _report({"id": "CVE-2026-137940", "fix_versions": [], "aliases": ["GHSA-rr9w-vmjp-9cg9"]})
    errors, notes = evaluate(report, {"CVE-2026-137940": "R-03"})
    assert errors == []
    assert notes == ["pillow 13.0.0: CVE-2026-137940 accepted until a fix is released (risk register R-03)."]


def test_exception_matches_an_alias() -> None:
    report = _report({"id": "PYSEC-2099-1", "fix_versions": [], "aliases": ["CVE-2026-137940"]})
    errors, _ = evaluate(report, {"CVE-2026-137940": "R-03"})
    assert errors == []


def test_accepted_finding_fails_once_a_fix_exists() -> None:
    report = _report({"id": "CVE-2026-137940", "fix_versions": ["13.0.1"], "aliases": []})
    errors, notes = evaluate(report, {"CVE-2026-137940": "R-03"})
    assert notes == []
    assert errors == ["pillow 13.0.0: CVE-2026-137940 now has a fix (13.0.1): upgrade and remove the exception."]


def test_stale_exception_fails() -> None:
    errors, _ = evaluate({"dependencies": []}, {"CVE-2026-137940": "R-03"})
    assert errors == ["Exception CVE-2026-137940 no longer matches any finding: remove it from ACCEPTED."]


def test_every_exception_references_the_risk_register() -> None:
    assert ACCEPTED
    assert all(ref.startswith("R-") for ref in ACCEPTED.values())
