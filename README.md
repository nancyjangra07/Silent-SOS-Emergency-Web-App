# Silent SOS Emergency Web App

A safety-focused web platform that enables users in unsafe or threatening situations to trigger discreet, non-verbal emergency alerts, share live GPS movement with trusted contacts in real time, and track incident response through a live dashboard.

> Built in alignment with the **Unified Mentor** project specification (referenced against personal safety workflows such as **bSafe**).

- **Live Deployment:** https://silent-sos-emergency-web-app-fr83.netlify.app/
- **Source Repository:** https://github.com/nancyjangra07/Silent-SOS-Emergency-Web-App

---

## Key Features

- **Disguised "Daily Notes" SOS Trigger (`/`):**
  - Functions as a working checklist/notes app (`short-tap +` to add notes, check off or delete items) with customizable cover titles (`Daily Notes`, `Study Tasks`, `Grocery List`, `My Journal`).
  - **Hold `+` for 1.5s** or press **`Shift+S`** to trigger an SOS silently—with zero sound, vibration, or visual alarm on the user's device.
  - **Triple-tap the page heading** and enter your **Safe PIN** to discreetly end an active alert.
- **Safety Hub & Walk-With-Me Timer (`/safety`):**
  - Countdown check-in timer (`5`, `15`, or `30` min) that runs across tabs and automatically triggers a `"Check-In Missed"` SOS if not cancelled before expiry.
  - Regional public emergency helplines (`India`, `Global / EU`, `USA / Canada`, `UK`) with `tel:` dial links.
  - Quick links to the nearest police station and hospital/ER around your GPS, plus one-click GPS pin copying and alert category presets.
- **Full Email Contact Directory & Trusted SOS (`/contacts`):**
  - Import your full contact list via **Google Contacts CSV**, **Outlook/Apple CSV**, **vCard (`.vcf`)**, or the mobile **Device Contact Picker** (`navigator.contacts`).
  - Search and filter the directory, and mark up to **5 Trusted SOS** contacts who receive emergency alerts.
- **Emergency Alert Dashboard (`/dashboard`):**
  - Live KPI metrics (Active Now, Total Alerts, Acknowledgment Rate, Average Response Time) and backend server health (`/api/health`).
  - Interactive Leaflet live map, status filters (`All`, `Active`, `Resolved`), expandable notification delivery logs (`email`/`sms`), inline Safe PIN resolution, and **CSV incident report export**.
- **Public Live Tracker (`/track/:id`):**
  - Shareable responder view powered by **Socket.IO** (`alert:update`) + polling fallback, showing live GPS trail, accuracy, device battery level (when supported), responder ETA acknowledgment (`"I'm on my way"`), Google Maps directions, and timestamped activity logs.
- **Settings & Multi-Account Support (`/settings`):**
  - Switch between saved user accounts on the browser, sign in/register/switch to demo mode, and customize theme mode (`System` / `Light` / `Dark`), light page background color, accent color, text size, and cover title.

---

## Tech Stack

- **Frontend (`SOS_Frontend`):** React 18, Vite 5, React Router 6, Leaflet, Socket.IO Client
- **Backend (`SOS_Backend`):** Node.js 24, Express 4, Socket.IO 4, built-in `node:sqlite` (`DatabaseSync`), `bcryptjs`, `jsonwebtoken`, `nodemailer`
- **Deployment:** Docker & Docker Compose, Nginx, Render (`render.yaml`), Vercel (`vercel.json`), Netlify (`_redirects`)

---

## Project Structure

```text
Silent SOS Emergency Web App/
├── SOS_Frontend/          # React + Vite web app
│   ├── public/            # Netlify SPA redirects
│   ├── src/
│   │   ├── pages/         # Auth, Sos, Safety, Contacts, Dashboard, Track, Settings
│   │   ├── api.js         # REST + Socket.IO client & localStorage fallback
│   │   ├── appearance.js  # Theme, accent, background, and disguise presets
│   │   ├── contactImport.js # CSV, vCard (.vcf), and Device Contact Picker parsers
│   │   ├── geo.js         # Geolocation helper
│   │   └── Map.jsx        # Leaflet map & movement path renderer
│   ├── Dockerfile
│   ├── nginx.conf
│   └── vercel.json
├── SOS_Backend/           # Node.js + Express + Socket.IO + SQLite API
│   ├── src/
│   │   ├── middleware/    # JWT authentication middleware
│   │   ├── routes/        # auth, contacts, alerts
│   │   ├── services/      # Email (SMTP) & SMS (Twilio) notification dispatcher
│   │   ├── app.js         # Express + Socket.IO factory
│   │   ├── db.js          # SQLite schema, migrations, and queries
│   │   └── server.js      # HTTP server with graceful shutdown
│   ├── test/              # Node test runner integration suite
│   └── Dockerfile
├── docs/
│   ├── PRD.md             # Product Requirements Document
│   ├── TECHNICAL_DOCS.md  # Architecture, DB schema, and API specification
│   └── DEPLOYMENT.md      # Local, Docker, Render, Vercel, and Netlify guides
├── docker-compose.yml
└── render.yaml
```

---

## Quick Start (Local Development)

Requires **Node.js 22.5+** (tested on Node `v24.13.0` for built-in `node:sqlite`).

1. **Start Backend (`SOS_Backend`):**
   ```bash
   cd SOS_Backend
   npm install
   npm run dev
   ```
   Runs at `http://localhost:4000` (health check: `GET /api/health`).

2. **Start Frontend (`SOS_Frontend`):**
   ```bash
   cd SOS_Frontend
   npm install
   npm run dev
   ```
   Opens at `http://localhost:5173`. Click **Use quick demo account** or register a new account.

3. **Run Tests & Production Build:**
   ```bash
   npm --prefix SOS_Backend test
   npm --prefix SOS_Frontend run build
   ```

---

## Documentation

- [Product Requirements Document (PRD)](./docs/PRD.md)
- [Technical Documentation (Architecture, Schema & APIs)](./docs/TECHNICAL_DOCS.md)
- [Deployment Guide](./docs/DEPLOYMENT.md)
