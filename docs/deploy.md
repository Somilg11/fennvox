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
| `FENNVOX_SESSION_SECONDS` | Run, optional | Longest call, 900 by default |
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

Anyone with a company link can start calls, which use your Sarvam credits. Anyone with the board link can switch its language; each text is paid for once per language. There is no limit per visitor yet, so keep `FENNVOX_MAX_SESSIONS` low and watch usage. A new version ends the calls in progress.
