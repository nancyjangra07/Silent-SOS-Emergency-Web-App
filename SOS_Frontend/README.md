# Silent SOS – Frontend (React + Vite)
```bash
npm install
npm run dev
```

## Modes
- **Backend mode (default with `.env`)**: `.env` sets `VITE_API_URL=http://localhost:4000` to connect to `SOS_Backend` (Express + Socket.IO + SQLite). Sign in, register, or click **Use quick demo account**, then hold `+` for 1.5 s on the Daily Notes screen.
- **Offline/Demo mode (no backend)**: Leave `VITE_API_URL` empty in `.env`. Data stays in `localStorage`.

## Backend Contract
- Auth: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/demo`, `GET /api/auth/me`, `PUT /api/auth/pin`
- Contacts: `GET /api/contacts`, `PUT /api/contacts`
- Alerts: `GET /api/alerts`, `POST /api/alerts`, `GET /api/alerts/:id`, `POST /api/alerts/:id/location`, `POST /api/alerts/:id/ack`, `POST /api/alerts/:id/resolve`
- Socket.IO: emit `"join"` (`alertId` or `"user:<userId>"`), receive `"alert:update"`
