import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

/**
 * Initialize SQLite database and schema for Silent SOS.
 * Uses Node.js built-in node:sqlite so no native build tools are required.
 */
export function createDb(dbPath = "./data/silent-sos.db") {
  if (dbPath !== ":memory:") {
    fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      safe_pin TEXT NOT NULL DEFAULT '1234',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS contacts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      relation TEXT NOT NULL DEFAULT 'Trusted',
      is_trusted INTEGER NOT NULL DEFAULT 1,
      source TEXT NOT NULL DEFAULT 'manual',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS alerts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL CHECK (status IN ('SENT', 'ACKNOWLEDGED', 'RESOLVED')),
      category TEXT NOT NULL DEFAULT 'Silent SOS',
      battery INTEGER,
      triggered_at INTEGER NOT NULL,
      ack_at INTEGER,
      resolved_at INTEGER,
      ack_by TEXT,
      ack_eta TEXT,
      last_lat REAL,
      last_lng REAL,
      last_acc REAL,
      last_loc_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS alert_locations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      alert_id TEXT NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      acc REAL,
      recorded_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS alert_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      alert_id TEXT NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
      logged_at INTEGER NOT NULL,
      msg TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      alert_id TEXT NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
      contact_name TEXT NOT NULL,
      channel TEXT NOT NULL,
      recipient TEXT NOT NULL,
      status TEXT NOT NULL,
      detail TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_contacts_user ON contacts(user_id);
    CREATE INDEX IF NOT EXISTS idx_alerts_user ON alerts(user_id, triggered_at DESC);
    CREATE INDEX IF NOT EXISTS idx_locations_alert ON alert_locations(alert_id, id);
    CREATE INDEX IF NOT EXISTS idx_logs_alert ON alert_logs(alert_id, id);
    CREATE INDEX IF NOT EXISTS idx_notifications_alert ON notifications(alert_id, created_at);
  `);

  // Safe migrations for existing local SQLite files
  const migrations = [
    "ALTER TABLE contacts ADD COLUMN relation TEXT NOT NULL DEFAULT 'Trusted'",
    "ALTER TABLE contacts ADD COLUMN is_trusted INTEGER NOT NULL DEFAULT 1",
    "ALTER TABLE contacts ADD COLUMN source TEXT NOT NULL DEFAULT 'manual'",
    "ALTER TABLE alerts ADD COLUMN category TEXT NOT NULL DEFAULT 'Silent SOS'",
    "ALTER TABLE alerts ADD COLUMN battery INTEGER",
    "ALTER TABLE alerts ADD COLUMN ack_eta TEXT",
  ];
  for (const sql of migrations) {
    try {
      db.exec(sql);
    } catch {
      // Column already exists
    }
  }

  const stmt = {
    getUserByEmail: db.prepare("SELECT * FROM users WHERE email = ?"),
    getUserById: db.prepare("SELECT id, name, email, phone, safe_pin, created_at FROM users WHERE id = ?"),
    getUserPin: db.prepare("SELECT safe_pin FROM users WHERE id = ?"),
    insertUser: db.prepare(
      "INSERT INTO users (id, name, email, phone, password_hash, safe_pin, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    ),
    updatePin: db.prepare("UPDATE users SET safe_pin = ? WHERE id = ?"),

    listContactsRaw: db.prepare(
      "SELECT id, name, phone, email, relation, is_trusted, source FROM contacts WHERE user_id = ? ORDER BY is_trusted DESC, created_at ASC"
    ),
    listTrustedContacts: db.prepare(
      "SELECT id, name, phone, email, relation FROM contacts WHERE user_id = ? AND is_trusted = 1 ORDER BY created_at ASC"
    ),
    countTrustedContacts: db.prepare(
      "SELECT COUNT(*) AS cnt FROM contacts WHERE user_id = ? AND is_trusted = 1"
    ),
    getContactById: db.prepare(
      "SELECT id, name, phone, email, relation, is_trusted, source FROM contacts WHERE id = ? AND user_id = ?"
    ),
    updateContactTrusted: db.prepare(
      "UPDATE contacts SET is_trusted = ? WHERE id = ? AND user_id = ?"
    ),
    deleteContactsByUser: db.prepare("DELETE FROM contacts WHERE user_id = ?"),
    insertContact: db.prepare(
      "INSERT INTO contacts (id, user_id, name, phone, email, relation, is_trusted, source, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
    ),

    insertAlert: db.prepare(
      `INSERT INTO alerts (id, user_id, status, category, battery, triggered_at, last_lat, last_lng, last_acc, last_loc_at)
       VALUES (?, ?, 'SENT', ?, ?, ?, ?, ?, ?, ?)`
    ),
    getAlertRow: db.prepare(
      `SELECT a.*, u.name AS user_name
       FROM alerts a
       JOIN users u ON u.id = a.user_id
       WHERE a.id = ?`
    ),
    listAlertRowsByUser: db.prepare(
      `SELECT a.*, u.name AS user_name
       FROM alerts a
       JOIN users u ON u.id = a.user_id
       WHERE a.user_id = ?
       ORDER BY a.triggered_at DESC`
    ),
    updateAlertLocation: db.prepare(
      "UPDATE alerts SET last_lat = ?, last_lng = ?, last_acc = ?, last_loc_at = ? WHERE id = ?"
    ),
    ackAlert: db.prepare(
      "UPDATE alerts SET status = 'ACKNOWLEDGED', ack_at = ?, ack_by = ?, ack_eta = ? WHERE id = ? AND status = 'SENT'"
    ),
    resolveAlert: db.prepare(
      "UPDATE alerts SET status = 'RESOLVED', resolved_at = ? WHERE id = ? AND status != 'RESOLVED'"
    ),

    insertLocation: db.prepare(
      "INSERT INTO alert_locations (alert_id, lat, lng, acc, recorded_at) VALUES (?, ?, ?, ?, ?)"
    ),
    listLocations: db.prepare(
      "SELECT lat, lng, acc, recorded_at AS t FROM alert_locations WHERE alert_id = ? ORDER BY id ASC"
    ),

    insertLog: db.prepare("INSERT INTO alert_logs (alert_id, logged_at, msg) VALUES (?, ?, ?)"),
    listLogs: db.prepare("SELECT logged_at AS t, msg FROM alert_logs WHERE alert_id = ? ORDER BY id ASC"),

    insertNotification: db.prepare(
      `INSERT INTO notifications (id, alert_id, contact_name, channel, recipient, status, detail, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ),
    listNotifications: db.prepare(
      `SELECT id, contact_name AS contactName, channel, recipient, status, detail, created_at AS createdAt
       FROM notifications WHERE alert_id = ? ORDER BY created_at ASC`
    ),
  };

  function hydrateAlert(row) {
    if (!row) return null;
    const loc =
      row.last_lat != null && row.last_lng != null
        ? { lat: row.last_lat, lng: row.last_lng, acc: row.last_acc ?? 0, t: row.last_loc_at }
        : null;
    const pathRows = stmt.listLocations.all(row.id);
    const logRows = stmt.listLogs.all(row.id);
    const notificationRows = stmt.listNotifications.all(row.id);
    return {
      id: row.id,
      userId: row.user_id,
      userName: row.user_name,
      status: row.status,
      category: row.category || "Silent SOS",
      battery: row.battery ?? null,
      triggeredAt: row.triggered_at,
      ackAt: row.ack_at ?? null,
      resolvedAt: row.resolved_at ?? null,
      ackBy: row.ack_by ?? null,
      ackEta: row.ack_eta ?? null,
      responseTimeMs: row.ack_at != null ? row.ack_at - row.triggered_at : null,
      loc,
      path: pathRows.map((p) => ({ lat: p.lat, lng: p.lng, acc: p.acc ?? 0, t: p.t })),
      log: logRows.map((l) => ({ t: l.t, msg: l.msg })),
      notifications: notificationRows,
    };
  }

  const mapContact = (r) => ({
    id: r.id,
    name: r.name,
    phone: r.phone,
    email: r.email,
    relation: r.relation || "Trusted",
    isTrusted: Boolean(r.is_trusted),
    source: r.source || "manual",
  });

  const normPhone = (p) => String(p || "").replace(/[^\d+]/g, "");

  return {
    raw: db,
    stmt,
    hydrateAlert,
    listContacts(userId) {
      return stmt.listContactsRaw.all(userId).map(mapContact);
    },
    getAlertById(id) {
      return hydrateAlert(stmt.getAlertRow.get(id));
    },
    listAlertsByUser(userId) {
      return stmt.listAlertRowsByUser.all(userId).map(hydrateAlert);
    },
    replaceContacts(userId, contacts) {
      db.exec("BEGIN");
      try {
        stmt.deleteContactsByUser.run(userId);
        const now = Date.now();
        for (let i = 0; i < contacts.length; i++) {
          const c = contacts[i];
          stmt.insertContact.run(
            c.id,
            userId,
            c.name,
            c.phone || "",
            c.email || "",
            c.relation || "Trusted",
            c.isTrusted === false ? 0 : 1,
            c.source || "manual",
            now + i
          );
        }
        db.exec("COMMIT");
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }
      return stmt.listContactsRaw.all(userId).map(mapContact);
    },
    importContacts(userId, incoming, source = "import") {
      const existing = stmt.listContactsRaw.all(userId);
      const seenEmails = new Set(existing.map((c) => c.email.trim().toLowerCase()).filter(Boolean));
      const seenPhones = new Set(existing.map((c) => normPhone(c.phone)).filter(Boolean));
      let added = 0;
      let skipped = 0;
      const now = Date.now();

      db.exec("BEGIN");
      try {
        for (let i = 0; i < incoming.length; i++) {
          const c = incoming[i];
          const emailKey = String(c.email || "").trim().toLowerCase();
          const phoneKey = normPhone(c.phone);
          if ((emailKey && seenEmails.has(emailKey)) || (phoneKey && seenPhones.has(phoneKey))) {
            skipped++;
            continue;
          }
          if (emailKey) seenEmails.add(emailKey);
          if (phoneKey) seenPhones.add(phoneKey);
          stmt.insertContact.run(
            c.id,
            userId,
            c.name,
            c.phone || "",
            c.email || "",
            c.relation || "Directory",
            0,
            source,
            now + i
          );
          added++;
        }
        db.exec("COMMIT");
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }
      return { added, skipped, contacts: stmt.listContactsRaw.all(userId).map(mapContact) };
    },
    close() {
      db.close();
    },
  };
}
