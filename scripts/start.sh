#!/usr/bin/env bash
# Runs the production app in one container: the frontend is public, the backend stays private.
set -euo pipefail
cd "$(dirname "$0")/.."
site="${NEXT_PUBLIC_SITE_URL:-http://localhost:3000}"
export FENNVOX_ORIGIN="${FENNVOX_ORIGIN:-${site%/}}"
export FENNVOX_DATABASE="${FENNVOX_DATABASE:-/data/fennvox.sqlite3}"
folder="$(dirname "$FENNVOX_DATABASE")"
mkdir -p "$folder"
# Hosts attach the disk as root. Take it over once, then drop to an ordinary account.
if [[ "$(id -u)" == 0 ]]; then
  chown -R app:app "$folder"
  exec setpriv --reuid=app --regid=app --init-groups env HOME=/home/app "$0" "$@"
fi
backend_pid=''
frontend_pid=''
stop() {
  trap - EXIT INT TERM
  [[ -z "$frontend_pid" ]] || kill "$frontend_pid" 2>/dev/null || true
  [[ -z "$backend_pid" ]] || kill "$backend_pid" 2>/dev/null || true
  wait || true
}
trap stop EXIT
trap 'stop; exit 0' INT TERM
# See scripts/dev.sh for the two unusual options. One worker: calls live in its memory.
WEBSOCKETS_MAX_LINE_LENGTH=16384 PYTHONPATH=backend python -m uvicorn fennvox.app:app \
  --host 127.0.0.1 --port 8000 --no-proxy-headers --no-access-log \
  --ws-max-size 65536 --ws-max-queue 16 --limit-concurrency 200 --timeout-graceful-shutdown 5 &
backend_pid=$!
(cd frontend && exec node node_modules/next/dist/bin/next start --hostname 0.0.0.0 --port "${PORT:-3000}") &
frontend_pid=$!
# If either half stops, stop the container so the host starts it again.
while kill -0 "$backend_pid" 2>/dev/null && kill -0 "$frontend_pid" 2>/dev/null; do sleep 1; done
echo 'One of the two servers stopped.' >&2
exit 1
