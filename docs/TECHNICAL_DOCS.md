# Technical Documentation — Silent SOS Emergency Web App

## 1. System Architecture

```mermaid
flowchart LR
  User["User Browser (React + Vite SPA)"] -->|HTTPS REST + JWT| API["Express API Server"]
  User <-->|WebSocket / Socket.IO| IO["Socket.IO Server"]
  Responder["Trusted Contact (/track/:id)"] -->|Public GET / POST ack| API
  Responder <-->|alert:update room| IO
  API --> DB[("SQLite (node:sqlite WAL)")]
  API --> Notify["Notification Dispatcher"]
  Notify -->|SMTP| Email["Nodemailer (Email)"]
  Notify -->|REST API| SMS["Twilio (SMS)"]
```

### Design Principles
- **Dual-mode Frontend (`SOS_Frontend/src/api.js`):** When `VITE_API_URL` is configured, all requests go to `SOS_Backend` with JWT Bearer authentication and Socket.IO real-time updates. When `VITE_API_URL` is empty, `MOCK` mode persists data in `localStorage` for zero-backend demos.
- **Zero-Dependency SQLite (`node:sqlite`):** `SOS_Backend` uses Node.js 24's built-in `DatabaseSync` with `PRAGMA journal_mode = WAL` and `PRAGMA foreign_keys = ON`, avoiding C++ native compilation issues across environments.

---

## 2. Frontend Architecture (`SOS_Frontend`)

| Route | Component | Access | Purpose |
| :--- | :--- | :--- | :--- |
| `/` | `pages/Sos.jsx` | Auth / Demo | Disguised Daily Notes checklist, 1.5s hold `+` & `Shift+S` triggers, `watchPosition` GPS streaming, triple-tap Safe PIN resolve drawer. |
| `/safety` | `pages/Safety.jsx` | Auth / Demo | Walk-With-Me auto-SOS countdown timer, regional emergency helplines, nearby Police/Hospital links, category presets. |
| `/contacts` | `pages/Contacts.jsx` | Auth / Demo | Full contact directory, Google/Outlook CSV & `.vcf` import, Device Contact Picker, search, and up to 5 Trusted SOS toggles + Safe PIN management. |
| `/dashboard` | `pages/Dashboard.jsx` | Auth / Demo | Live KPI summary, Leaflet map of active alerts, status filters, expandable notification logs, Safe PIN resolution, CSV export. |
| `/settings` | `pages/Settings.jsx` | Auth / Demo | Multi-account switcher (`savedAccounts`), Light/Dark/System theme, light page background colors, accent colors, text size, cover title. |
| `/track/:id` | `pages/Track.jsx` | **Public** | Shareable live tracker with Leaflet trail, battery %, GPS copy, responder name + ETA acknowledge button, directions, and activity log. |

### Key Frontend Modules
- `src/geo.js`: Promisified high-accuracy `navigator.geolocation.getCurrentPosition` wrapper (`timeout: 4000 ms`).
- `src/contactImport.js`: Client-side RFC-style CSV parser (supporting Google Contacts multi-value `:::` cells), vCard 3.0/4.0 parser (`.vcf` with folded line unfolding), and `navigator.contacts.select` wrapper.
- `src/appearance.js`: Persists and applies `data-theme`, `data-bg`, `data-accent`, `data-size`, `document.title`, and `<meta name="theme-color">` immediately on boot and change.

---

## 3. Database Schema (`SOS_Backend/src/db.js`)

```mermaid
erDiagram
  users ||--o{ contacts : owns
  users ||--o{ alerts : triggers
  alerts ||--o{ alert_locations : records
  alerts ||--o{ alert_logs : logs
  alerts ||--o{ notifications : dispatches

  users {
    TEXT id PK
    TEXT name
    TEXT email UK
    TEXT phone
    TEXT password_hash
    TEXT safe_pin
    INTEGER created_at
  }
  contacts {
    TEXT id PK
    TEXT user_id FK
    TEXT name
    TEXT phone
    TEXT email
    TEXT relation
    INTEGER is_trusted
    TEXT source
    INTEGER created_at
  }
  alerts {
    TEXT id PK
    TEXT user_id FK
    TEXT status
    TEXT category
    INTEGER battery
    INTEGER triggered_at
    INTEGER ack_at
    INTEGER resolved_at
    TEXT ack_by
    TEXT ack_eta
    REAL last_lat
    REAL last_lng
    REAL last_acc
    INTEGER last_loc_at
  }
```

### Additional Tables
- `alert_locations`: `(id AUTOINCREMENT, alert_id FK, lat, lng, acc, recorded_at)` — stores full breadcrumb trail for Leaflet polyline rendering.
- `alert_logs`: `(id AUTOINCREMENT, alert_id FK, logged_at, msg)` — chronological incident audit trail.
- `notifications`: `(id PK, alert_id FK, contact_name, channel, recipient, status, detail, created_at)` — tracks `sent`, `simulated`, or `failed` delivery per contact channel.

Safe `ALTER TABLE` migrations run at startup in `createDb()` so existing SQLite databases upgrade cleanly without manual scripts.

---

## 4. REST API & Socket.IO Specification

Base URL: `http://localhost:4000` (or deployed backend URL)

### Health
- `GET /api/health` → `200 OK` `{ status: "ok", uptimeSec, timestamp }`

### Authentication (`/api/auth`)
| Method & Path | Auth | Body | Response |
| :--- | :--- | :--- | :--- |
| `POST /api/auth/register` | Public | `{ name, email, phone?, password, safePin? }` | `201` `{ token, user }` |
| `POST /api/auth/login` | Public | `{ email, password }` | `200` `{ token, user }` |
| `POST /api/auth/demo` | Public | — | `200` `{ token, user }` (seeds `demo@silentsos.local` if absent) |
| `GET /api/auth/me` | Bearer | — | `200` `{ id, name, email, phone, safePin }` |
| `PUT /api/auth/pin` | Bearer | `{ safePin }` (`4–6` digits) | `200` `{ safePin }` |

### Contacts (`/api/contacts`)
| Method & Path | Auth | Query / Body | Response |
| :--- | :--- | :--- | :--- |
| `GET /api/contacts` | Bearer | `?q=&trusted=1` | `200` Array of `{ id, name, phone, email, relation, isTrusted, source }` |
| `PUT /api/contacts` | Bearer | Array of contacts (max 5 `isTrusted: true`) | `200` Saved contacts array |
| `POST /api/contacts/import` | Bearer | `{ contacts: [...], source }` (max 2,500) | `201` `{ added, skipped, contacts }` |
| `PATCH /api/contacts/:id/trust` | Bearer | `{ isTrusted }` (max 5 `isTrusted: true`) | `200` Updated contacts array |

### Alerts (`/api/alerts`)
| Method & Path | Auth | Body | Response |
| :--- | :--- | :--- | :--- |
| `GET /api/alerts` | Bearer | — | `200` User's hydrated alerts (newest first) |
| `POST /api/alerts` | Bearer | `{ loc?, category?, battery? }` | `201` Hydrated alert; notifies `is_trusted = 1` contacts |
| `GET /api/alerts/:id` | Public | — | `200` Hydrated alert for `/track/:id` |
| `POST /api/alerts/:id/location` | Bearer (owner) | `{ loc: { lat, lng, acc?, t? } }` | `200` Appends breadcrumb & emits `alert:update` |
| `POST /api/alerts/:id/ack` | Public | `{ who?, eta? }` | `200` `SENT` → `ACKNOWLEDGED`, records `responseTimeMs` |
| `POST /api/alerts/:id/resolve` | Bearer (owner) | `{ pin? }` | `200` Verifies `safe_pin` (`403` on mismatch), sets `RESOLVED` |

### Socket.IO Events
- Client emits `"join"` with `<alertId>` (for `/track/:id`) or `"user:<userId>"` (for `/dashboard`).
- Server emits `"alert:update"` with the full hydrated alert object whenever an alert is created, receives a new GPS point, is acknowledged, or is resolved.

---

## 5. Security & Error Handling
- **Password Hashing:** `bcryptjs` with salt rounds `10`.
- **Token Auth:** HMAC-SHA256 JWT (`7d` expiry) checked via `requireAuth` middleware.
- **CORS:** Enforced against `CLIENT_URL` (comma-separated origins) when `NODE_ENV=production` and `CLIENT_URL` is not `*`.
- **Payload Caps:** Express JSON body limit set to `2mb` to accommodate bulk CSV/vCard contact imports while preventing unbounded payloads.
- **Safe PIN Guard:** Resolving an alert via `POST /api/alerts/:id/resolve` verifies the user's server-stored `safe_pin` and returns `403 Forbidden` if incorrect.

---

## 6. Verification & Automated Tests

Run the backend integration test suite (`SOS_Backend/test/api.test.js`, using an isolated `:memory:` SQLite database):
```bash
npm --prefix SOS_Backend test
```
Covered scenarios:
1. Health check, registration, trusted contacts with relation, SOS creation with category & battery, real-time Socket.IO `alert:update` on GPS update, public acknowledgment with ETA, `403` rejection on wrong Safe PIN, and resolution with correct Safe PIN.
2. Bulk contact directory import with deduplication, 5-trusted-SOS cap enforcement (`400` on 6th), and verifying SOS notifications dispatch exclusively to trusted contacts.

Run the frontend production bundle check:
```bash
npm --prefix SOS_Frontend run build
```
