from __future__ import annotations

from typing import Any

from django.core.management.base import BaseCommand, CommandError

from apps.common.integrity import ownership_violations


class Command(BaseCommand):
    help = "Check the ownership rules that span tables (docs/database/SCHEMA.md). Exits 1 if any row breaks one."

    def handle(self, *args: Any, **options: Any) -> None:
        violations = ownership_violations()
        for rule, count in violations.items():
            self.stdout.write(f"{'FAIL' if count else 'ok  '} {rule}: {count}")
        broken = sum(violations.values())
        if broken:
            raise CommandError(f"{broken} row(s) break an ownership rule.")
        self.stdout.write(self.style.SUCCESS("Every ownership rule holds."))
