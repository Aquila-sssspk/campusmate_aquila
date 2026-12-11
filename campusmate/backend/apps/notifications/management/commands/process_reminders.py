"""
Process due deadline reminders.

    python manage.py process_reminders              # run once (use from cron)
    python manage.py process_reminders --loop 60    # keep running, every 60 s (local dev)
"""
import time

from django.core.management.base import BaseCommand

from apps.notifications.email import smtp_configured
from apps.notifications.reminders import process_due_reminders


class Command(BaseCommand):
    help = "Send due 24-hour registration deadline reminders (idempotent)."

    def add_arguments(self, parser):
        parser.add_argument("--loop", type=int, default=0, help="Repeat every N seconds.")

    def handle(self, *args, **options):
        mode = "SMTP" if smtp_configured() else "local dev outbox (NOT delivered)"
        self.stdout.write(f"Email transport: {mode}")
        while True:
            stats = process_due_reminders()
            self.stdout.write(
                f"sent={stats['sent']} skipped={stats['skipped']} "
                f"failed={stats['failed']} requeued={stats['requeued']}"
            )
            if not options["loop"]:
                break
            time.sleep(options["loop"])
