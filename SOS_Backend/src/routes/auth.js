import crypto from "node:crypto";
import express from "express";
import bcrypt from "bcryptjs";
import { requireAuth, signToken } from "../middleware/auth.js";

function sanitizeUser(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    safePin: row.safe_pin,
  };
}

export function createAuthRouter(db) {
  const router = express.Router();

  router.post("/register", async (req, res) => {
    const name = String(req.body?.name || "").trim();
    const email = String(req.body?.email || "").trim().toLowerCase();
    const phone = String(req.body?.phone || "").trim();
    const password = String(req.body?.password || "");
    const safePin = String(req.body?.safePin || "1234").trim();

    if (!name || !email || password.length < 6) {
      return res.status(400).json({ error: "Name, email, and a password (6+ chars) are required." });
    }
    if (!/^\d{4,6}$/.test(safePin)) {
      return res.status(400).json({ error: "Safe PIN must be 4 to 6 digits." });
    }
    if (db.stmt.getUserByEmail.get(email)) {
      return res.status(409).json({ error: "An account with that email already exists." });
    }

    const id = crypto.randomUUID();
    const passwordHash = await bcrypt.hash(password, 10);
    db.stmt.insertUser.run(id, name, email, phone, passwordHash, safePin, Date.now());
    const user = sanitizeUser(db.stmt.getUserById.get(id));
    return res.status(201).json({ token: signToken(user), user });
  });

  router.post("/login", async (req, res) => {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    const row = db.stmt.getUserByEmail.get(email);
    if (!row || !(await bcrypt.compare(password, row.password_hash))) {
      return res.status(401).json({ error: "Invalid email or password." });
    }
    const user = sanitizeUser(row);
    return res.json({ token: signToken(user), user });
  });

  router.post("/demo", async (_req, res) => {
    const email = "demo@silentsos.local";
    let row = db.stmt.getUserByEmail.get(email);
    if (!row) {
      const id = crypto.randomUUID();
      const hash = await bcrypt.hash("demo1234", 10);
      db.stmt.insertUser.run(id, "Demo User", email, "+15550100", hash, "1234", Date.now());
      db.replaceContacts(id, [
        { id: crypto.randomUUID(), name: "Trusted Friend", phone: "+15550199", email: "friend@example.com" },
      ]);
      row = db.stmt.getUserByEmail.get(email);
    }
    const user = sanitizeUser(row);
    return res.json({ token: signToken(user), user });
  });

  router.get("/me", requireAuth, (req, res) => {
    const row = db.stmt.getUserById.get(req.user.id);
    if (!row) return res.status(404).json({ error: "User not found" });
    return res.json(sanitizeUser(row));
  });

  router.put("/pin", requireAuth, (req, res) => {
    const safePin = String(req.body?.safePin || "").trim();
    if (!/^\d{4,6}$/.test(safePin)) {
      return res.status(400).json({ error: "Safe PIN must be 4 to 6 digits." });
    }
    db.stmt.updatePin.run(safePin, req.user.id);
    return res.json({ safePin });
  });

  return router;
}
