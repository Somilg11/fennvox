#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ ! -x .venv/bin/python || ! -d frontend/node_modules ]]; then
  echo 'Run ./scripts/setup.sh first.'; exit 1
fi
if [[ "${1:-}" == "--sarvam" ]]; then
  export FENNVOX_PROVIDER=sarvam
  export FENNVOX_MODEL=sarvam-105b
elif [[ $# -gt 0 ]]; then
  echo 'Usage: ./scripts/dev.sh [--sarvam]'; exit 2
fi
backend_pid=''
frontend_pid=''
cleanup() {
  [[ -z "$backend_pid" ]] || kill "$backend_pid" 2>/dev/null || true
  [[ -z "$frontend_pid" ]] || kill "$frontend_pid" 2>/dev/null || true
}
trap cleanup EXIT INT TERM
# The backend answers only this computer, so it must see the frontend as the caller and not the
# visitor address the frontend passes on.
# Local browsers share localhost cookies; allow a bounded 16 KiB handshake line.
WEBSOCKETS_MAX_LINE_LENGTH=16384 PYTHONPATH=backend .venv/bin/uvicorn fennvox.app:app --host 127.0.0.1 --port 8000 --no-proxy-headers \
  --ws-max-size 65536 --ws-max-queue 16 --limit-concurrency 200 &
backend_pid=$!
npm --prefix frontend run dev &
frontend_pid=$!
echo 'Fennvox: http://localhost:3000. Ctrl-C stops it.'
while kill -0 "$backend_pid" 2>/dev/null && kill -0 "$frontend_pid" 2>/dev/null; do sleep 1; done
