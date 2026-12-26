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
# Local browsers share localhost cookies; allow a bounded 16 KiB handshake line.
WEBSOCKETS_MAX_LINE_LENGTH=16384 PYTHONPATH=backend .venv/bin/uvicorn fennvox.app:app --host localhost --port 8000 \
  --ws-max-size 65536 --ws-max-queue 16 --limit-concurrency 32 &
backend_pid=$!
npm --prefix frontend run dev &
frontend_pid=$!
echo 'Playground: http://localhost:3000. API: http://localhost:8000. Ctrl-C stops both.'
while kill -0 "$backend_pid" 2>/dev/null && kill -0 "$frontend_pid" 2>/dev/null; do sleep 1; done
