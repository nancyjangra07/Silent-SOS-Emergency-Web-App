import crypto from "node:crypto";
import express from "express";
import { requireAuth } from "../middleware/auth.js";
import { dispatchSosNotifications } from "../services/notify.js";

function parseLoc(raw) {
  if (!raw || typeof raw.lat !== "number" || typeof raw.lng !== "number") return null;
  if (!Number.isFinite(raw.lat) || !Number.isFinite(raw.lng)) return null;
  return {
    lat: raw.lat,
    lng: raw.lng,
    acc: typeof raw.acc === "number" && Number.isFinite(raw.acc) ? raw.acc : 0,
    t: typeof raw.t === "number" && Number.isFinite(raw.t) ? raw.t : Date.now(),
  };
}

export function createAlertsRouter(db, io, clientUrl) {
  const router = express.Router();

  const emitUpdate = (alert) => {
    io.to(alert.id).emit("alert:update", alert);
    io.to(`user:${alert.userId}`).emit("alert:update", alert);
  };

  router.get("/", requireAuth, (req, res) => {
    return res.json(db.listAlertsByUser(req.user.id));
  });

  router.post("/", requireAuth, async (req, res) => {
    const now = Date.now();
    const id = `A${now}-${crypto.randomBytes(3).toString("hex")}`;
    const loc = parseLoc(req.body?.loc);
    const category = String(req.body?.category || "Silent SOS").trim() || "Silent SOS";
    const batteryRaw = req.body?.battery;
    const battery =
      typeof batteryRaw === "number" && Number.isFinite(batteryRaw)
        ? Math.max(0, Math.min(100, Math.round(batteryRaw)))
        : null;

    db.stmt.insertAlert.run(
      id,
      req.user.id,
      category,
      battery,
      now,
      loc ? loc.lat : null,
      loc ? loc.lng : null,
      loc ? loc.acc : null,
      loc ? loc.t : null
    );
    if (loc) {
      db.stmt.insertLocation.run(id, loc.lat, loc.lng, loc.acc, loc.t);
    }

    const contacts = db.stmt.listTrustedContacts.all(req.user.id);
    db.stmt.insertLog.run(
      id,
      now,
      contacts.length
        ? `${category} triggered and dispatched to ${contacts.length} contact(s)`
        : `${category} triggered (no contacts configured yet)`
    );

    const user = db.stmt.getUserById.get(req.user.id) || { id: req.user.id, name: req.user.name };
    const created = db.getAlertById(id);

    if (contacts.length > 0) {
      await dispatchSosNotifications({
        db,
        alert: created,
        user,
        contacts,
        clientUrl,
      });
    }

    const hydrated = db.getAlertById(id);
    emitUpdate(hydrated);
    return res.status(201).json(hydrated);
  });

  // Publicly accessible by unique alert ID so trusted contacts can open /track/:id
  router.get("/:id", (req, res) => {
    const alert = db.getAlertById(req.params.id);
    if (!alert) return res.status(404).json({ error: "Alert not found" });
    return res.json(alert);
  });

  router.post("/:id/location", requireAuth, (req, res) => {
    const existing = db.stmt.getAlertRow.get(req.params.id);
    if (!existing) return res.status(404).json({ error: "Alert not found" });
    if (existing.user_id !== req.user.id) return res.status(403).json({ error: "Forbidden" });
    if (existing.status === "RESOLVED") return res.status(409).json({ error: "Alert is already resolved" });

    const loc = parseLoc(req.body?.loc);
    if (!loc) return res.status(400).json({ error: "Valid lat and lng coordinates are required." });

    db.stmt.updateAlertLocation.run(loc.lat, loc.lng, loc.acc, loc.t, existing.id);
    db.stmt.insertLocation.run(existing.id, loc.lat, loc.lng, loc.acc, loc.t);

    const updated = db.getAlertById(existing.id);
    emitUpdate(updated);
    return res.json(updated);
  });

  // Public by unique alert ID so contacts on /track/:id can acknowledge
  router.post("/:id/ack", (req, res) => {
    const existing = db.stmt.getAlertRow.get(req.params.id);
    if (!existing) return res.status(404).json({ error: "Alert not found" });

    if (existing.status === "SENT") {
      const who = String(req.body?.who || "Contact").trim() || "Contact";
      const eta = String(req.body?.eta || "").trim() || null;
      const now = Date.now();
      db.stmt.ackAlert.run(now, who, eta, existing.id);
      db.stmt.insertLog.run(existing.id, now, eta ? `${who} is on the way (ETA: ${eta})` : `${who} is on the way`);
    }

    const updated = db.getAlertById(existing.id);
    emitUpdate(updated);
    return res.json(updated);
  });

  router.post("/:id/resolve", requireAuth, (req, res) => {
    const existing = db.stmt.getAlertRow.get(req.params.id);
    if (!existing) return res.status(404).json({ error: "Alert not found" });
    if (existing.user_id !== req.user.id) return res.status(403).json({ error: "Forbidden" });

    const providedPin = req.body?.pin != null ? String(req.body.pin).trim() : null;
    if (providedPin !== null) {
      const userRow = db.stmt.getUserPin.get(req.user.id);
      if (userRow && providedPin !== userRow.safe_pin) {
        return res.status(403).json({ error: "Incorrect safe PIN" });
      }
    }

    if (existing.status !== "RESOLVED") {
      const now = Date.now();
      db.stmt.resolveAlert.run(now, existing.id);
      db.stmt.insertLog.run(existing.id, now, "Resolved by user");
    }

    const updated = db.getAlertById(existing.id);
    emitUpdate(updated);
    return res.json(updated);
  });

  return router;
}
