#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ ! -x .venv/bin/python || ! -d frontend/node_modules ]]; then
  echo 'Run ./scripts/setup.sh first.'; exit 1
fi
backend_pid=''
frontend_pid=''
cleanup() {
  [[ -z "$backend_pid" ]] || kill "$backend_pid" 2>/dev/null || true
  [[ -z "$frontend_pid" ]] || kill "$frontend_pid" 2>/dev/null || true
}
trap cleanup EXIT INT TERM
PYTHONPATH=backend .venv/bin/uvicorn fennvox.app:app --host 127.0.0.1 --port 8000 \
  --reload --reload-dir backend --ws-max-size 65536 --ws-max-queue 16 --limit-concurrency 32 &
backend_pid=$!
npm --prefix frontend run dev &
frontend_pid=$!
echo 'Playground: http://localhost:3000. API: http://localhost:8000. Ctrl-C stops both.'
while kill -0 "$backend_pid" 2>/dev/null && kill -0 "$frontend_pid" 2>/dev/null; do sleep 1; done
