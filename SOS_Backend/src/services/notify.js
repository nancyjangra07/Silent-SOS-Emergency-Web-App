import crypto from "node:crypto";
import nodemailer from "nodemailer";

function getMailer() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) return null;
  return nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT || 587),
    secure: Number(SMTP_PORT) === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });
}

async function sendTwilioSms(to, body) {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM;
  if (!sid || !token || !from) return { sent: false, reason: "twilio-unconfigured" };

  const form = new URLSearchParams({ To: to, From: from, Body: body });
  const auth = Buffer.from(`${sid}:${token}`).toString("base64");
  const resp = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: form.toString(),
  });
  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`Twilio error ${resp.status}: ${text}`);
  }
  return { sent: true };
}

/**
 * Dispatches silent SOS notifications to all trusted contacts and records
 * every delivery attempt in the notifications table.
 */
export async function dispatchSosNotifications({ db, alert, user, contacts, clientUrl }) {
  const trackUrl = `${clientUrl.replace(/\/$/, "")}/track/${alert.id}`;
  const locText = alert.loc
    ? `Last GPS: ${alert.loc.lat.toFixed(5)}, ${alert.loc.lng.toFixed(5)}`
    : "Waiting for GPS fix";
  const message = `SILENT SOS from ${user.name}. Open live location: ${trackUrl} (${locText})`;
  const mailer = getMailer();
  const records = [];

  for (const contact of contacts) {
    if (contact.email) {
      let status = "simulated";
      let detail = `Track URL: ${trackUrl}`;
      if (mailer) {
        try {
          await mailer.sendMail({
            from: process.env.SMTP_FROM || "Silent SOS <no-reply@silentsos.local>",
            to: contact.email,
            subject: `URGENT: Silent SOS Alert from ${user.name}`,
            text: message,
          });
          status = "sent";
          detail = "Delivered via SMTP";
        } catch (err) {
          status = "failed";
          detail = err.message;
        }
      }
      const id = crypto.randomUUID();
      db.stmt.insertNotification.run(id, alert.id, contact.name, "email", contact.email, status, detail, Date.now());
      records.push({ id, contactName: contact.name, channel: "email", recipient: contact.email, status, detail });
    }

    if (contact.phone) {
      let status = "simulated";
      let detail = `SMS queued with link: ${trackUrl}`;
      try {
        const res = await sendTwilioSms(contact.phone, message);
        if (res.sent) {
          status = "sent";
          detail = "Delivered via Twilio SMS";
        }
      } catch (err) {
        status = "failed";
        detail = err.message;
      }
      const id = crypto.randomUUID();
      db.stmt.insertNotification.run(id, alert.id, contact.name, "sms", contact.phone, status, detail, Date.now());
      records.push({ id, contactName: contact.name, channel: "sms", recipient: contact.phone, status, detail });
    }
  }

  return records;
}
