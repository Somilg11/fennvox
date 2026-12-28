# Deployment

The whole app runs in one container. The frontend listens on port 3000 (or `$PORT`) and passes calls and data to the backend, which only answers inside the container. SQLite lives on a disk mounted at `/data`.

## What the host must offer

- Builds a `Dockerfile` and gives an `https` address. Phones refuse the microphone without it.
- A persistent disk. Without one, every restart deletes all companies, tickets and calls.
- WebSocket connections that may stay open for 15 minutes.
- One running copy, always on, with about 1 GB of memory. Calls live in memory, so do not scale to two copies or let it sleep.

Railway, Render (paid, with a disk) and Fly.io offer these. None has a region in India; Singapore is the nearest. Vercel alone does not fit, because the backend is one long-running process with a local disk.

## Settings

| Name | When | Value |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Build and run | The final address, such as `https://your-app.example`. A change needs a new build |
| `SARVAM_API_KEY` | Run, secret | Your Sarvam key. Used for calls, manuals, machine details and board translation |
| `FENNVOX_ALLOW_SIGNUP` | Run | `true` to create your company, then `false` |
| `FENNVOX_MAX_SESSIONS` | Run, optional | Calls at the same time, 4 by default |
| `FENNVOX_SESSION_SECONDS` | Run, optional | Longest call, 300 by default, at most 900 |
| `FENNVOX_CALLS_PER_VISITOR` | Run, optional | Calls from one network address before a one-hour pause, 5 by default |
| `FENNVOX_DAILY_CALL_MINUTES` | Run, optional | Call time per day for the whole server, 60 by default |
| `FENNVOX_CLIENT_IP_HEADER` | Run | The header in which the host gives the visitor's address, `x-real-ip` by default. See below |
| `FENNVOX_DEMO_MODE` | Build and run, optional | `true` for a public demo: a viewer account with sample data, and no new companies |
| `FENNVOX_VIEWER_PASSWORD` | Run, optional | Password shown to viewers. It is public, so never reuse a real one |
| `FENNVOX_DEVELOPER_MODE` | Build and run, optional | `true` shows the playground, analytics and architecture |
| `FENNVOX_ORIGIN` | Run, optional | Only for extra addresses, separated by commas. It replaces the site address, so list that too |

Never pass a key as a build argument: build arguments stay readable in the image.

## Steps

1. Create a service from this repository. The host finds the `Dockerfile`.
2. Add a disk mounted at `/data`.
3. Get the public address, add the settings above, then build again so the address is included.
4. Set the health check path to `/api/health`. It answers 200 once the servers run, and `"ready": true` when a Sarvam key is set. It does not test the key.
5. Open `/admin#new`, create your company, then set `FENNVOX_ALLOW_SIGNUP=false` and restart.
6. Open the call link on a phone and make one real call.

For a public demo, skip step 5: set `FENNVOX_DEMO_MODE=true` and `FENNVOX_DEVELOPER_MODE=true` before you build, and share the site address. To have your own company beside the sample one, create it before you turn demo mode on.

## The visitor's address

The call limit counts per network address, which only the host knows. Railway names `X-Real-IP` and Fly.io `Fly-Client-IP` (set `fly-client-ip`). For Render, look it up first. Without the header all visitors share one allowance.

The hosts do not say clearly whether a visitor can fake these headers, so test it once after you deploy. The check opens a few silent calls that each claim another address. It uses next to no speech credits, but your connection then waits an hour:

```bash
.venv/bin/python scripts/check_call_limit.py https://your-app.example your-call-link
```

The daily minutes hold in any case, because they do not depend on an address.

## Try it on this computer

```bash
docker build -t fennvox .
docker run --rm -p 3000:3000 --env-file .env -v fennvox-data:/data fennvox
```

`--env-file` keeps quotes as part of a value, so write values in `.env` without them. If `.env` sets `FENNVOX_DATABASE`, add `-e FENNVOX_DATABASE=/data/fennvox.sqlite3`; otherwise the data is not on the disk.

## Backups

Copy the database with SQLite's own backup, which is safe while the app runs, then download the file:

```bash
python -c "import sqlite3; sqlite3.connect('/data/fennvox.sqlite3').backup(sqlite3.connect('/data/backup.sqlite3'))"
```

The file holds names, phone numbers and transcripts. Store it privately.

## Limits

Anyone with a company link can start calls, which use your Sarvam credits. Anyone with the board link can switch its language; each text is paid for once per language. The call limits cap how much call time a day can cost. They do not cover manuals, machine details and translations, which need an admin or are paid for once. A few silent connections can still keep all lines busy for a while. A new version ends the calls in progress.
