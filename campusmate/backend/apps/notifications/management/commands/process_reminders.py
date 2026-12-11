"""
Process due deadline reminders.

    python manage.py process_reminders              # run once (use from cron)
    python manage.py process_reminders --loop 60    # keep running, every 60 s (local dev)
    python manage.py process_reminders --simulate-now "2026-12-14T09:00+07:00"
        # DEMO ONLY: process as if it were that time, to show a reminder without waiting
"""
import time
from datetime import datetime

from django.core.management.base import BaseCommand

from apps.notifications.email import smtp_configured
from apps.notifications.reminders import process_due_reminders


class Command(BaseCommand):
    help = "Send due 24-hour registration deadline reminders (idempotent)."

    def add_arguments(self, parser):
        parser.add_argument("--loop", type=int, default=0, help="Repeat every N seconds.")
        parser.add_argument(
            "--simulate-now",
            help="Demo/testing only: ISO datetime with offset to treat as 'now'.",
        )

    def handle(self, *args, **options):
        mode = "SMTP" if smtp_configured() else "local dev outbox (NOT delivered)"
        self.stdout.write(f"Email transport: {mode}")
        simulated = None
        if options.get("simulate_now"):
            simulated = datetime.fromisoformat(options["simulate_now"])
            if simulated.tzinfo is None:
                raise SystemExit("--simulate-now needs a timezone offset, e.g. +07:00")
            self.stdout.write(self.style.WARNING(f"SIMULATED time: {simulated.isoformat()}"))
        while True:
            stats = process_due_reminders(now=simulated)
            self.stdout.write(
                f"sent={stats['sent']} skipped={stats['skipped']} "
                f"failed={stats['failed']} requeued={stats['requeued']}"
            )
            if not options["loop"]:
                break
            time.sleep(options["loop"])
