# Backend

Express backend for authentication and ephemeral GPU instance orchestration.

## Environment

Copy `.env.example` to `.env` and adjust values.

Required settings:

- `MONGODB_URI` and `MONGODB_DB`
- `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`
- DigitalOcean fields (`DO_API_TOKEN`, `DO_REGION`, `DO_SIZE`, `DO_IMAGE`) when `DO_MOCK=false`
- Terminal SSH fields for real-time shell access when `DO_MOCK=false`:
  - `DO_SSH_KEYS` (comma-separated DO key IDs/fingerprints to inject into droplets)
  - Private key: `DO_SSH_PRIVATE_KEY` and/or `DO_SSH_PRIVATE_KEY_PATH`, or **no env needed** if the matching private key is already on the API host as `~/.ssh/id_ed25519`, `id_rsa`, or `id_ecdsa` (first one found is used; same pair as in `DO_SSH_KEYS`)
  - Optional: `DO_SSH_USER`, `DO_SSH_PORT`, `DO_SSH_KEY_PASSPHRASE`

`VPS_TTL_MINUTES` defaults to `60`, so each user gets at most one active 1-hour instance at a time.

## Run MongoDB Locally

```bash
pnpm db:up
```

Stop it with:

```bash
pnpm db:down
```

## Development

```bash
pnpm dev
```
