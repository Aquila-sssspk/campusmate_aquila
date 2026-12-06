#!/bin/sh
set -e

if [ "${DB_ENGINE:-mysql}" = "mysql" ]; then
  echo "Waiting for MySQL at ${DB_HOST}:${DB_PORT}..."
  python - <<'PY'
import os, socket, sys, time
host, port = os.getenv("DB_HOST", "db"), int(os.getenv("DB_PORT", "3306"))
for _ in range(60):
    try:
        socket.create_connection((host, port), timeout=2).close()
        sys.exit(0)
    except OSError:
        time.sleep(1)
sys.exit("MySQL did not become available in time.")
PY
fi

python manage.py migrate --noinput
python manage.py collectstatic --noinput >/dev/null

if [ "${SEED_DEMO_DATA:-false}" = "true" ]; then
  python manage.py seed_demo
fi

exec "$@"
