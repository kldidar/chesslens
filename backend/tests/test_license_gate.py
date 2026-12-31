"""The licence gate for runtime Python dependencies (R-13, ``tools/license_gate.py``)."""

from __future__ import annotations

from email.message import Message

import pytest

from tools import license_gate as gate


def meta(*, expression: str = "", field: str = "", classifiers: tuple[str, ...] = ()) -> Message:
    message = Message()
    if expression:
        message["License-Expression"] = expression
    if field:
        message["License"] = field
    for classifier in classifiers:
        message["Classifier"] = classifier
    return message


@pytest.mark.parametrize(
    ("metadata", "expected"),
    [
        (meta(expression="MIT", field="BSD"), "MIT"),  # the SPDX expression wins
        (meta(field="BSD-3-Clause"), "BSD-3-Clause"),
        (meta(field="MIT OR Apache-2.0"), "MIT OR Apache-2.0"),
        (meta(field="New BSD"), "BSD-3-Clause"),
        (meta(field="PSFL"), "PSF-2.0"),
        (meta(classifiers=("License :: OSI Approved :: MIT License",)), "MIT"),
        # Two licence classifiers mean the user may choose either.
        (
            meta(
                field="Dual License",
                classifiers=("License :: OSI Approved :: BSD License", "License :: OSI Approved :: Apache Software License"),
            ),
            "Apache-2.0 OR BSD",
        ),
        (meta(field="Copyright (c) 2026 Someone\n\nPermission is hereby granted..."), None),  # a whole licence text
        (meta(classifiers=("License :: Other/Proprietary License",)), None),
        (meta(), None),
    ],
)
def test_the_licence_is_read_from_the_metadata(metadata: Message, expected: str | None) -> None:
    assert gate.licence_of(metadata) == expected


@pytest.mark.parametrize(
    ("name", "licence", "ok"),
    [
        ("somepkg", "MIT", True),
        ("somepkg", "BSD", True),
        ("somepkg", "Apache-2.0 OR GPL-2.0-only", True),  # one permissive choice is enough
        ("somepkg", "MIT AND GPL-3.0-only", False),  # both apply
        ("somepkg", "GPL-3.0-only", False),
        ("somepkg", "LGPL-3.0-only", False),  # copyleft needs a review, however weak
        ("somepkg", "(MIT OR Apache-2.0) AND BSD-3-Clause", False),  # compound: read by a person
        ("somepkg", None, False),
        ("chess", "GPL-3.0-or-later", True),  # reviewed
        ("chess", "AGPL-3.0-or-later", False),  # reviewed under another licence: read it again
    ],
)
def test_the_verdict(name: str, licence: str | None, ok: bool) -> None:
    assert gate.judge(name, licence).ok is ok


def test_the_closure_follows_extras_and_leaves_development_tools_out() -> None:
    found, missing = gate.runtime_closure(["psycopg[binary]>=3.2", "celery[redis]>=5.5"])
    assert not missing
    assert {"psycopg", "psycopg-binary", "celery", "kombu", "redis"} <= found.keys()
    assert not {"pytest", "ruff", "mypy", "bandit"} & found.keys()


def test_a_missing_requirement_is_reported() -> None:
    found, missing = gate.runtime_closure(["no-such-package-for-chesslens>=1", "django"])
    assert missing == {"no-such-package-for-chesslens"}
    assert "django" in found


def test_a_marker_for_another_platform_is_skipped() -> None:
    found, missing = gate.runtime_closure(['pywin32>=300; sys_platform == "win32"'])
    assert not found and not missing


def test_every_reviewed_entry_names_a_copyleft_or_noted_package_with_a_reason() -> None:
    for name, (licence, reason) in gate.REVIEWED.items():
        assert licence and len(reason) > 10, name
        assert gate.canonical(name) == name


def test_the_installed_runtime_passes(capsys: pytest.CaptureFixture[str]) -> None:
    assert gate.main([]) == 0
    out = capsys.readouterr().out
    assert "chess" in out and "GPL-3.0-or-later" in out
    assert "OK:" in out and f"{len(gate.REVIEWED)} reviewed" in out
