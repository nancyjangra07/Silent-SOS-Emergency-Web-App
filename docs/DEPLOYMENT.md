# Deployment Guide — Silent SOS Emergency Web App

## 1. Environment Variables

### Backend (`SOS_Backend/.env`)
| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `PORT` | No | `4000` | HTTP + Socket.IO listening port |
| `NODE_ENV` | Prod | `development` | Set to `production` to enforce `CLIENT_URL` CORS |
| `CLIENT_URL` | Yes | `http://localhost:5173` | Frontend origin(s), comma-separated (used for CORS and tracking link URLs in SMS/Email) |
| `JWT_SECRET` | Yes | — | Long random secret string for signing JWTs |
| `DB_PATH` | No | `./data/silent-sos.db` | SQLite database file path (mount persistent storage here in production) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Optional | — | Enable real Email notifications via Nodemailer (otherwise logged as `simulated`) |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM` | Optional | — | Enable real SMS notifications via Twilio REST API |

### Frontend (`SOS_Frontend/.env`)
| Variable | Required | Description |
| :--- | :--- | :--- |
| `VITE_API_URL` | Yes (for backend mode) | Public URL of `SOS_Backend` (e.g. `https://silent-sos-backend.onrender.com`). Leave empty to run offline demo mode. |

---

## 2. Option A: Docker Compose (Single-Command Full Stack)

Requires **Docker** and **Docker Compose**:
```bash
docker compose up --build -d
```
- Frontend served by Nginx on `http://localhost:5173` (with SPA fallback configured in `SOS_Frontend/nginx.conf`).
- Backend running on `http://localhost:4000` with SQLite data persisted in the `sos_data` Docker volume.
- Stop with `docker compose down` (add `-v` only if you want to wipe the database volume).

---

## 3. Option B: Cloud Hosting (Render + Vercel / Netlify)

### Backend on Render
1. Push the repository to GitHub.
2. Create a **Blueprint** or **Web Service** on [Render](https://render.com/) using `render.yaml` (or manually set Root Directory to `SOS_Backend`, Build Command `npm install`, Start Command `npm start`, Node `24.x`).
3. Set `JWT_SECRET` (auto-generated in `render.yaml`), `NODE_ENV=production`, and `CLIENT_URL` to your deployed frontend URL.
4. *(Recommended for persistent data across restarts)* Attach a Render Persistent Disk mounted at `/opt/render/project/src/SOS_Backend/data` and set `DB_PATH=/opt/render/project/src/SOS_Backend/data/silent-sos.db`.

### Frontend on Vercel
1. Import the repository on [Vercel](https://vercel.com/) with Root Directory set to `SOS_Frontend`.
2. Add Environment Variable `VITE_API_URL` pointing to your Render backend URL (e.g., `https://silent-sos-backend.onrender.com`).
3. `SOS_Frontend/vercel.json` automatically rewrites SPA routes (`/track/:id`, `/safety`, `/contacts`, `/dashboard`, `/settings`) to `/index.html`.

### Frontend on Netlify
1. Import the repository on [Netlify](https://www.netlify.com/) with Base Directory `SOS_Frontend`, Build Command `npm run build`, Publish Directory `dist`.
2. Set `VITE_API_URL` in Netlify site environment variables.
3. `SOS_Frontend/public/_redirects` handles SPA client-side route rewrites automatically.

---

## 4. Production Checklist
- [ ] Replace default `JWT_SECRET` with a strong random value.
- [ ] Set `CLIENT_URL` on backend to the exact HTTPS frontend domain (no trailing slash).
- [ ] Set `VITE_API_URL` on frontend to the exact HTTPS backend domain (HTTPS is required by browsers for Geolocation API in production).
- [ ] Configure `SMTP_*` and/or `TWILIO_*` if real Email/SMS delivery is desired.
- [ ] Verify `GET <backend-url>/api/health` returns `{"status":"ok",...}` and test `/track/:id` refresh in the browser.
