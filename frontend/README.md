# Frontend

Next.js dashboard for user registration/login and managing ephemeral GPU instances.

## Environment

Create `.env.local` from `.env.example` and adjust values if needed.

The UI now uses token-based auth (`/api/auth/*`) and calls protected GPU endpoints.
Each authenticated user can keep only one active 1-hour instance at a time.
Droplet terminal at `/droplets` uses xterm.js + backend WebSocket gateway for real-time shell access.

## Development

From the workspace root:

```bash
pnpm install
pnpm dev:frontend
```

Or from this folder:

```bash
pnpm dev
```

The app runs on `http://localhost:3000` and expects the backend API at `http://localhost:4000` by default.
