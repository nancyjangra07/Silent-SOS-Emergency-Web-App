# Silent SOS – Backend (Node.js + Express + Socket.IO + SQLite)

## Setup
```bash
npm install
cp .env.example .env   # already created for local dev
npm run dev
```

Runs on `http://localhost:4000` by default and persists data in `data/silent-sos.db` using Node.js built-in SQLite (`node:sqlite`).

## API Endpoints
- `GET /api/health` — Health check
- `POST /api/auth/register` — Register user (`name`, `email`, `phone`, `password`, `safePin`)
- `POST /api/auth/login` — Sign in (`email`, `password`)
- `POST /api/auth/demo` — Sign into/seed demo account (`demo@silentsos.local`)
- `GET /api/auth/me` — Current user profile (Bearer token)
- `PUT /api/auth/pin` — Update Safe PIN (`4-6` digits)
- `GET /api/contacts` / `PUT /api/contacts` — Manage up to 5 trusted contacts
- `GET /api/alerts` — List user alerts
- `POST /api/alerts` — Trigger silent SOS (`{ loc }`) and dispatch notifications
- `GET /api/alerts/:id` — Public tracking link view
- `POST /api/alerts/:id/location` — Append GPS fix (`{ loc }`) and broadcast `alert:update`
- `POST /api/alerts/:id/ack` — Acknowledge alert (`{ who }`) and broadcast `alert:update`
- `POST /api/alerts/:id/resolve` — Resolve alert with Safe PIN (`{ pin }`) and broadcast `alert:update`

## Tests
```bash
npm test
```
