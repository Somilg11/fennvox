# One container for the whole app. Port 3000 (or $PORT) is public; the database lives in /data.
FROM node:22-slim AS web
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend ./
# Both are fixed when the frontend is built. The address must be the final https one.
ARG NEXT_PUBLIC_SITE_URL=http://localhost:3000
ARG FENNVOX_DEVELOPER_MODE=false
ARG FENNVOX_DEMO_MODE=false
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL FENNVOX_DEVELOPER_MODE=$FENNVOX_DEVELOPER_MODE FENNVOX_DEMO_MODE=$FENNVOX_DEMO_MODE NEXT_TELEMETRY_DISABLED=1
RUN npm run build && npm prune --omit=dev && rm -rf .next/cache

FROM python:3.11-slim
RUN apt-get update && apt-get install -y --no-install-recommends libstdc++6 && rm -rf /var/lib/apt/lists/* \
  && useradd --create-home app
COPY --from=web /usr/local/bin/node /usr/local/bin/node
WORKDIR /app
COPY pyproject.toml requirements.lock ./
# The lock also pins local speech and test tools; only what the hosted app imports is installed.
RUN python -c "import tomllib; print('\n'.join(tomllib.load(open('pyproject.toml','rb'))['project']['dependencies']))" > /tmp/needed.txt \
  && pip install --no-cache-dir -r /tmp/needed.txt -c requirements.lock && rm /tmp/needed.txt
COPY backend/fennvox backend/fennvox
COPY scripts/start.sh scripts/start.sh
COPY --from=web --chown=app:app /app/frontend frontend
ARG NEXT_PUBLIC_SITE_URL=http://localhost:3000
ARG FENNVOX_DEVELOPER_MODE=false
ARG FENNVOX_DEMO_MODE=false
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL FENNVOX_DEVELOPER_MODE=$FENNVOX_DEVELOPER_MODE FENNVOX_DEMO_MODE=$FENNVOX_DEMO_MODE \
  FENNVOX_PROVIDER=sarvam FENNVOX_MODEL=sarvam-105b FENNVOX_DATABASE=/data/fennvox.sqlite3 \
  NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s \
  CMD python -c "import os,urllib.request as u; u.urlopen('http://127.0.0.1:'+os.getenv('PORT','3000')+'/api/health',timeout=4)"
CMD ["./scripts/start.sh"]
