import crypto from "node:crypto";
import express from "express";
import { requireAuth } from "../middleware/auth.js";

const MAX_TRUSTED = 5;

export function createContactsRouter(db) {
  const router = express.Router();

  router.get("/", requireAuth, (req, res) => {
    let list = db.listContacts(req.user.id);
    const q = String(req.query?.q || "").trim().toLowerCase();
    if (q) {
      list = list.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q)
      );
    }
    if (req.query?.trusted === "1") {
      list = list.filter((c) => c.isTrusted);
    }
    return res.json(list);
  });

  router.put("/", requireAuth, (req, res) => {
    if (!Array.isArray(req.body)) {
      return res.status(400).json({ error: "Contacts payload must be an array." });
    }

    const sanitized = [];
    let trustedCount = 0;
    for (const item of req.body) {
      const name = String(item?.name || "").trim();
      const phone = String(item?.phone || "").trim();
      const email = String(item?.email || "").trim();
      const relation = String(item?.relation || "Trusted").trim() || "Trusted";
      const isTrusted = item?.isTrusted === undefined ? true : Boolean(item.isTrusted);
      const source = String(item?.source || "manual").trim() || "manual";
      if (!name || (!phone && !email)) {
        return res.status(400).json({ error: "Each contact requires a name and a phone or email." });
      }
      if (isTrusted) trustedCount++;
      sanitized.push({
        id: String(item?.id || crypto.randomUUID()),
        name,
        phone,
        email,
        relation,
        isTrusted,
        source,
      });
    }

    if (trustedCount > MAX_TRUSTED) {
      return res.status(400).json({ error: `You can mark at most ${MAX_TRUSTED} contacts as Trusted SOS.` });
    }

    const saved = db.replaceContacts(req.user.id, sanitized);
    return res.json(saved);
  });

  router.post("/import", requireAuth, (req, res) => {
    const incoming = req.body?.contacts;
    const source = String(req.body?.source || "import").trim() || "import";
    if (!Array.isArray(incoming) || incoming.length === 0) {
      return res.status(400).json({ error: "Provide at least one contact to import." });
    }
    if (incoming.length > 2500) {
      return res.status(400).json({ error: "Import batch cannot exceed 2,500 contacts at once." });
    }

    const cleaned = [];
    for (const item of incoming) {
      const name = String(item?.name || "").trim();
      const phone = String(item?.phone || "").trim();
      const email = String(item?.email || "").trim();
      const relation = String(item?.relation || "Directory").trim() || "Directory";
      if (!name || (!phone && !email)) continue;
      cleaned.push({
        id: crypto.randomUUID(),
        name,
        phone,
        email,
        relation,
      });
    }

    if (cleaned.length === 0) {
      return res.status(400).json({ error: "No valid contacts with name and phone/email were found." });
    }

    const result = db.importContacts(req.user.id, cleaned, source);
    return res.status(201).json(result);
  });

  router.patch("/:id/trust", requireAuth, (req, res) => {
    const row = db.stmt.getContactById.get(req.params.id, req.user.id);
    if (!row) return res.status(404).json({ error: "Contact not found." });

    const nextTrusted = Boolean(req.body?.isTrusted);
    if (nextTrusted && !row.is_trusted) {
      const { cnt } = db.stmt.countTrustedContacts.get(req.user.id);
      if (cnt >= MAX_TRUSTED) {
        return res.status(400).json({ error: `You can have at most ${MAX_TRUSTED} Trusted SOS contacts.` });
      }
    }

    db.stmt.updateContactTrusted.run(nextTrusted ? 1 : 0, row.id, req.user.id);
    return res.json(db.listContacts(req.user.id));
  });

  return router;
}
