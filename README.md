# Digi Wrapper

Ephemeral VPS experience on DigitalOcean.

## Rules

- Use pnpm only.

## Run locally

1. Copy env files:
   - `backend/.env.example` -> `backend/.env`
   - `frontend/.env.example` -> `frontend/.env.local`
2. Install dependencies:
   - `pnpm install`
3. Start both apps:
   - `pnpm dev`

## Current implementation

- Backend API with VPS session lifecycle.
- File-backed JSON persistence for sessions and audit events.
- DigitalOcean client wrapper with mock mode (`DO_MOCK=true`).
- TTL scheduler to auto-destroy expired sessions.
- Frontend dashboard with Get VPS, status polling, countdown, and web terminal.
- Real-time terminal gateway over WebSocket (`/ws/terminal`) with SSH bridge.

## API

- `POST /api/vps` create session and droplet
- `GET /api/vps/:id` fetch session status
- `DELETE /api/vps/:id` destroy session and droplet

All API calls require `Authorization: Bearer <access token>`.

## Realtime terminal

- Browser terminal connects to backend WebSocket endpoint: `ws://localhost:4000/ws/terminal`
- Query params: `token=<JWT access token>&sessionId=<vps session id>`
- In real mode (`DO_MOCK=false`) configure SSH env vars in `backend/.env`:
  - `DO_SSH_KEYS` (comma-separated key IDs or fingerprints attached to droplet)
  - `DO_SSH_PRIVATE_KEY` or `DO_SSH_PRIVATE_KEY_PATH`
  - optional `DO_SSH_USER`, `DO_SSH_PORT`, `DO_SSH_KEY_PASSPHRASE`
