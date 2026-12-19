import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { io as ioClient } from "socket.io-client";
import { createApp } from "../src/app.js";

describe("Silent SOS Backend API", () => {
  let server;
  let db;
  let baseUrl;

  before(async () => {
    const appInstance = createApp({ dbPath: ":memory:", clientUrl: "http://localhost:5173" });
    server = appInstance.server;
    db = appInstance.db;
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    db.close();
  });

  it("supports health, register, contacts with relation, SOS trigger with battery/category, live location + Socket.IO, ack with ETA, and resolve", async () => {
    const healthResp = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthResp.status, 200);
    const health = await healthResp.json();
    assert.equal(health.status, "ok");

    const regResp = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Nancy",
        email: "nancy@example.com",
        phone: "+919999999999",
        password: "password123",
        safePin: "4321",
      }),
    });
    assert.equal(regResp.status, 201);
    const { token, user } = await regResp.json();
    assert.ok(token);
    assert.equal(user.safePin, "4321");

    const authHeaders = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    };

    const contactsResp = await fetch(`${baseUrl}/api/contacts`, {
      method: "PUT",
      headers: authHeaders,
      body: JSON.stringify([
        { name: "Mom", phone: "+919876543210", email: "mom@example.com", relation: "Family" },
      ]),
    });
    assert.equal(contactsResp.status, 200);
    const contacts = await contactsResp.json();
    assert.equal(contacts.length, 1);
    assert.equal(contacts[0].relation, "Family");

    const sosResp = await fetch(`${baseUrl}/api/alerts`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({
        loc: { lat: 30.7333, lng: 76.7794, acc: 12, t: Date.now() },
        category: "Check-In Missed",
        battery: 64,
      }),
    });
    assert.equal(sosResp.status, 201);
    const alert = await sosResp.json();
    assert.equal(alert.status, "SENT");
    assert.equal(alert.category, "Check-In Missed");
    assert.equal(alert.battery, 64);
    assert.equal(alert.notifications.length, 2);
    assert.equal(alert.path.length, 1);

    const sock = ioClient(baseUrl, { transports: ["websocket"] });
    await new Promise((resolve) => sock.on("connect", resolve));
    sock.emit("join", alert.id);

    const updatePromise = new Promise((resolve) => sock.once("alert:update", resolve));
    const locResp = await fetch(`${baseUrl}/api/alerts/${alert.id}/location`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ loc: { lat: 30.735, lng: 76.781, acc: 8, t: Date.now() } }),
    });
    assert.equal(locResp.status, 200);
    const updatedViaSocket = await updatePromise;
    assert.equal(updatedViaSocket.path.length, 2);
    sock.disconnect();

    const ackResp = await fetch(`${baseUrl}/api/alerts/${alert.id}/ack`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ who: "Mom", eta: "8 min" }),
    });
    assert.equal(ackResp.status, 200);
    const acked = await ackResp.json();
    assert.equal(acked.status, "ACKNOWLEDGED");
    assert.equal(acked.ackBy, "Mom");
    assert.equal(acked.ackEta, "8 min");
    assert.ok(acked.responseTimeMs >= 0);

    const badResolve = await fetch(`${baseUrl}/api/alerts/${alert.id}/resolve`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ pin: "0000" }),
    });
    assert.equal(badResolve.status, 403);

    const goodResolve = await fetch(`${baseUrl}/api/alerts/${alert.id}/resolve`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ pin: "4321" }),
    });
    assert.equal(goodResolve.status, 200);
    const resolved = await goodResolve.json();
    assert.equal(resolved.status, "RESOLVED");
  });

  it("imports full contact directory with deduplication, enforces 5 trusted SOS cap, and only notifies trusted contacts", async () => {
    const regResp = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Asha",
        email: "asha@example.com",
        password: "password123",
      }),
    });
    assert.equal(regResp.status, 201);
    const { token } = await regResp.json();
    const authHeaders = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    };

    const importResp = await fetch(`${baseUrl}/api/contacts/import`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({
        source: "Email CSV",
        contacts: [
          { name: "C1", email: "c1@example.com" },
          { name: "C2", email: "c2@example.com" },
          { name: "C3", email: "c3@example.com" },
          { name: "C4", email: "c4@example.com" },
          { name: "C5", email: "c5@example.com" },
          { name: "C6", email: "c6@example.com" },
          { name: "C1 Duplicate", email: "c1@example.com" },
        ],
      }),
    });
    assert.equal(importResp.status, 201);
    const imported = await importResp.json();
    assert.equal(imported.added, 6);
    assert.equal(imported.skipped, 1);
    assert.equal(imported.contacts.every((c) => c.isTrusted === false), true);

    // Mark 5 contacts as trusted; 6th should fail
    for (let i = 0; i < 5; i++) {
      const patchResp = await fetch(`${baseUrl}/api/contacts/${imported.contacts[i].id}/trust`, {
        method: "PATCH",
        headers: authHeaders,
        body: JSON.stringify({ isTrusted: true }),
      });
      assert.equal(patchResp.status, 200);
    }

    const sixthResp = await fetch(`${baseUrl}/api/contacts/${imported.contacts[5].id}/trust`, {
      method: "PATCH",
      headers: authHeaders,
      body: JSON.stringify({ isTrusted: true }),
    });
    assert.equal(sixthResp.status, 400);

    // Triggering SOS should notify only the 5 trusted contacts, not C6
    const sosResp = await fetch(`${baseUrl}/api/alerts`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ loc: { lat: 28.6, lng: 77.2, acc: 10, t: Date.now() } }),
    });
    assert.equal(sosResp.status, 201);
    const alert = await sosResp.json();
    assert.equal(alert.notifications.length, 5);
  });
});
