# Product Requirements Document (PRD) — Silent SOS Emergency Web App

**Collaborating Organization:** Unified Mentor  
**Reference Benchmark:** bSafe – Personal Safety App  
**Phase:** Phase 1 (Web Application)

---

## 1. Executive Summary & Context

The **Silent SOS Emergency Web App** is a safety-focused web platform built for situations where speaking or placing a phone call could escalate danger. Designed behind a calm, ordinary **Daily Notes** interface, it enables users to trigger a non-verbal SOS alert in a single gesture and stream live GPS coordinates to pre-configured trusted contacts until the alert is acknowledged and safely resolved.

---

## 2. Problem Statement

In situations involving harassment, stalking, domestic abuse, medical distress, or public safety threats:
- Victims may be unable to make phone calls.
- Speaking aloud can escalate danger or alert an aggressor.
- Panic impairs a person's ability to explain their exact address or landmarks.
- Response times are delayed when location details must be gathered verbally.
- Conventional emergency workflows rely heavily on voice communication.

---

## 3. Objectives

### Primary Objectives
- Enable **one-action silent emergency alerts** with zero sound or visual alarm on the sender's screen.
- Provide **real-time GPS location sharing** with continuous updates until resolution.
- Reduce response time through instant notification links and responder acknowledgment.
- Improve personal safety across public commutes and private spaces.

### Secondary Objectives
- Offer a discreet alternative to voice emergency calls (disguised notes interface + check-in timer).
- Enable a trusted-contact safety network (importable from email/device contact lists).
- Capture reliable, timestamped emergency data and CSV exports for responders and analysis.
- Support modular deployment suitable for individuals, campuses, and organizations.

---

## 4. Product Scope

### In Scope (Phase 1)
- Web-based emergency alert platform (`SOS_Frontend` + `SOS_Backend`)
- Discreet Silent SOS triggers (1.5s long-press on `+`, `Shift+S` shortcut, and automatic missed Check-In trigger)
- Continuous real-time GPS tracking via Geolocation API + Socket.IO
- Trusted contact management (up to 5 active SOS recipients selected from a full imported/manual directory)
- Multi-channel notification dispatch (Email via SMTP / SMS via Twilio, with persistent delivery logs)
- Alert status lifecycle (`SENT` → `ACKNOWLEDGED` → `RESOLVED`) with Safe PIN protection
- Emergency alert dashboard with KPIs, map, filters, and CSV incident reporting
- Public Safety Hub (Walk-With-Me timer, regional helplines, nearby police/hospital lookup)

### Out of Scope (Phase 1)
- Native Android / iOS mobile applications *(planned for Phase 2 via Capacitor)*
- Direct/automated police or 112/911 CAD dispatch integration *(manual `tel:` links provided instead)*
- AI-based threat or audio/video anomaly detection
- Offline cellular SMS fallback without internet connectivity

---

## 5. Functional Requirements

| ID | Requirement | Implementation Details |
| :--- | :--- | :--- |
| **FR-1** | **User Account & Safe PIN** | Register/Sign In/Demo login (`JWT` + `bcryptjs`), multi-account browser switching, and configurable 4–6 digit Safe PIN (`default: 1234`). |
| **FR-2** | **Silent SOS Trigger** | Hold `+` button for `1500 ms` or press `Shift+S` on the disguised Notes page. Produces no sound, vibration, or visible alert banner. Queues locally in `pendingSos` if offline and retries on `online`. |
| **FR-3** | **Walk-With-Me Check-In Timer** | Configurable `5`, `15`, or `30` minute countdown monitored across all pages; auto-fires `"Check-In Missed"` SOS if not cancelled before expiry. |
| **FR-4** | **Live Location Sharing** | Captures initial GPS fix + device battery % (when available) on trigger, then streams continuous `watchPosition` fixes to `/api/alerts/:id/location` and Socket.IO room updates. |
| **FR-5** | **Trusted Contact Network** | Import full directory from Google/Outlook CSV, vCard (`.vcf`), or mobile Contact Picker; search and select up to **5 Trusted SOS** contacts to receive alert links. |
| **FR-6** | **Alert Status Tracking** | `SENT` → `ACKNOWLEDGED` (responder enters optional name + ETA on `/track/:id`) → `RESOLVED` (requires Safe PIN via hidden triple-tap drawer or Dashboard modal). |
| **FR-7** | **Dashboard & Reporting** | Real-time KPI cards (Active, Total, Acknowledged %, Avg Response Time), live Leaflet map, notification logs, and CSV incident report export. |

---

## 6. Non-Functional Requirements

- **Fast Trigger Response (<2s):** Alert creation and Socket.IO broadcast execute in-process against local SQLite WAL storage; UI does not block on third-party UI renders.
- **Availability:** Health endpoint (`GET /api/health`) with Docker `HEALTHCHECK` and automatic graceful shutdown (`SIGINT`/`SIGTERM`).
- **Security & Privacy:** Passwords hashed via `bcryptjs`, stateless JWT Bearer auth for protected endpoints, server-side Safe PIN verification on resolve, and production CORS origin checks.
- **Responsive & Accessible UI:** Works on desktop and mobile viewports, supports Light/Dark/System themes, customizable light backgrounds, accent palettes, and normal/large text sizes.
- **Reliability Fallback:** If `VITE_API_URL` is unset, `SOS_Frontend` falls back to local demo mode (`localStorage`) so the UI remains testable offline.

---

## 7. User Flow (High-Level)

1. **Onboarding:** User registers (or uses quick demo account), imports or adds contacts, selects up to 5 Trusted SOS contacts, and sets a 4–6 digit Safe PIN.
2. **Everyday Disguise:** App opens to **Daily Notes** (title & appearance customizable in Settings).
3. **Trigger:** In an emergency, user holds `+` for 1.5s (or misses a Walk-With-Me check-in).
4. **Dispatch & Track:** Backend creates the alert, logs/sends SMS & Email tracking links (`/track/:id`), and streams live GPS fixes via Socket.IO.
5. **Response & Resolution:** A trusted contact opens `/track/:id`, views live map + directions, and taps **"I'm on my way"** (`ACKNOWLEDGED`). Once safe, the user triple-taps the heading (or uses Dashboard) and enters their Safe PIN (`RESOLVED`).

---

## 8. Data Requirements & KPIs

### Core Data Entities
- **User:** `id`, `name`, `email`, `phone`, `password_hash`, `safe_pin`, `created_at`
- **Contact:** `id`, `user_id`, `name`, `phone`, `email`, `relation`, `is_trusted`, `source`, `created_at`
- **Alert:** `id`, `user_id`, `status`, `category`, `battery`, `triggered_at`, `ack_at`, `resolved_at`, `ack_by`, `ack_eta`, `last_lat`, `last_lng`, `last_acc`, `last_loc_at`
- **Telemetry & Logs:** `alert_locations` (`lat`, `lng`, `acc`, `recorded_at`), `alert_logs` (`logged_at`, `msg`), `notifications` (`channel`, `recipient`, `status`, `detail`)

### Tracked KPIs (Dashboard)
- Active alerts count
- Total alerts sent
- Response acknowledgment rate (%)
- Average time to respond (`ackAt - triggeredAt`)
- System uptime (`/api/health` `uptimeSec`)

---

## 9. Assumptions & Constraints

- **Assumptions:** Users configure at least one Trusted SOS contact ahead of time; internet connectivity and browser Location permissions are enabled during an incident.
- **Constraints:** Phase 1 is web-only; GPS accuracy depends on client hardware/environment; real SMS/Email delivery requires configuring Twilio/SMTP environment variables (otherwise deliveries are recorded as `simulated` for safe testing).

---

## 10. Future Enhancements (Phase 2+)

- Native Android / iOS build via **Capacitor** (direct phone contact sync, background geolocation service, hardware volume-button trigger)
- Offline cellular SMS fallback when data connectivity is lost
- Direct emergency services API integration where supported
- Wearable device triggers & AI-assisted anomaly/distress detection
