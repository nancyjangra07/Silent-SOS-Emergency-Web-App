import { useEffect, useMemo, useRef, useState } from "react";
import { api, pin, MOCK } from "../api.js";
import { parseContactFile, pickDeviceContacts, supportsContactPicker } from "../contactImport.js";

const RELATIONS = ["Family", "Friend", "Neighbor", "Campus / Security", "Trusted"];

export default function Contacts({ user }) {
  const fileRef = useRef(null);
  const [list, setList] = useState([]);
  const [f, setF] = useState({ name: "", phone: "", email: "", relation: "Family", isTrusted: true });
  const [safePin, setSafePin] = useState(pin.get());
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState("ALL"); // "ALL" | "TRUSTED" | "DIRECTORY"
  const [feedback, setFeedback] = useState({ text: "", ok: true });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.contacts().then(setList).catch(() => {});
    if (!MOCK) {
      api
        .me()
        .then((u) => {
          if (u?.safePin) setSafePin(u.safePin);
        })
        .catch(() => {});
    }
  }, []);

  const trustedList = useMemo(() => list.filter((c) => c.isTrusted !== false), [list]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return list.filter((c) => {
      const trusted = c.isTrusted !== false;
      if (tab === "TRUSTED" && !trusted) return false;
      if (tab === "DIRECTORY" && trusted) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        (c.email || "").toLowerCase().includes(q) ||
        (c.phone || "").toLowerCase().includes(q)
      );
    });
  }, [list, query, tab]);

  const add = async (e) => {
    e.preventDefault();
    if (!f.name.trim() || !(f.phone.trim() || f.email.trim())) {
      return setFeedback({ text: "Add a name and a phone number or email.", ok: false });
    }
    if (f.isTrusted && trustedList.length >= 5) {
      return setFeedback({
        text: "You already have 5 Trusted SOS contacts. Uncheck Trusted SOS or remove one first.",
        ok: false,
      });
    }
    const next = [
      ...list,
      {
        id: crypto.randomUUID(),
        name: f.name.trim(),
        phone: f.phone.trim(),
        email: f.email.trim(),
        relation: f.relation,
        isTrusted: f.isTrusted,
        source: "manual",
      },
    ];
    try {
      const saved = await api.saveContacts(next);
      setList(Array.isArray(saved) ? saved : next);
      setF({ name: "", phone: "", email: "", relation: "Family", isTrusted: trustedList.length < 5 });
      setFeedback({ text: "Contact saved.", ok: true });
    } catch (error) {
      setFeedback({ text: error.message || "Could not save contact.", ok: false });
    }
  };

  const toggleTrust = async (contact) => {
    const nextVal = contact.isTrusted === false;
    try {
      const updated = await api.toggleTrust(contact.id, nextVal);
      setList(updated);
      setFeedback({
        text: nextVal
          ? `${contact.name} added to Trusted SOS alerts.`
          : `${contact.name} moved to directory only.`,
        ok: true,
      });
    } catch (error) {
      setFeedback({ text: error.message || "Could not update trusted status.", ok: false });
    }
  };

  const remove = async (id) => {
    const next = list.filter((c) => c.id !== id);
    try {
      const saved = await api.saveContacts(next);
      setList(Array.isArray(saved) ? saved : next);
      setFeedback({ text: "Contact removed.", ok: true });
    } catch (error) {
      setFeedback({ text: error.message || "Could not remove contact.", ok: false });
    }
  };

  const handleFileImport = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    try {
      const { contacts, source } = await parseContactFile(file);
      if (contacts.length === 0) {
        return setFeedback({ text: "No valid contacts found in that file.", ok: false });
      }
      const res = await api.importContacts(contacts, source);
      setList(res.contacts);
      setFeedback({
        text: `Imported ${res.added} contact(s) from ${source}${res.skipped ? ` (${res.skipped} duplicate(s) skipped)` : ""}. Mark up to 5 as Trusted SOS.`,
        ok: true,
      });
    } catch (error) {
      setFeedback({ text: error.message || "Could not import contact file.", ok: false });
    } finally {
      setBusy(false);
    }
  };

  const handleDeviceImport = async () => {
    setBusy(true);
    try {
      const contacts = await pickDeviceContacts();
      if (contacts.length === 0) return;
      const res = await api.importContacts(contacts, "Device");
      setList(res.contacts);
      setFeedback({
        text: `Imported ${res.added} device contact(s)${res.skipped ? ` (${res.skipped} skipped)` : ""}.`,
        ok: true,
      });
    } catch (error) {
      setFeedback({ text: error.message || "Could not read device contacts.", ok: false });
    } finally {
      setBusy(false);
    }
  };

  const savePin = async () => {
    try {
      await pin.set(safePin);
      setFeedback({ text: "Safe PIN updated.", ok: true });
    } catch (error) {
      setFeedback({ text: error.message || "Safe PIN must be 4 to 6 digits.", ok: false });
    }
  };

  return (
    <section>
      <div className="page-head">
        <div>
          <h1>Contacts</h1>
          <p className="muted">
            {user?.email
              ? `Contact directory linked to ${user.email}. Choose up to 5 Trusted SOS contacts.`
              : "Manage your full contact directory and choose up to 5 Trusted SOS contacts."}
          </p>
        </div>
        <div className="inline">
          <span className="pill accent">{trustedList.length} / 5 Trusted SOS</span>
          <span className="pill">{list.length} total</span>
        </div>
      </div>

      {feedback.text && (
        <div className="card" style={{ marginBottom: 14 }} role="alert">
          <span className={feedback.ok ? "success" : "error"}>{feedback.text}</span>
        </div>
      )}

      {/* Import full contact list connected with user's email */}
      <div className="card" style={{ marginBottom: 14 }}>
        <h2>Import email or phone contact list</h2>
        <p className="muted small">
          Export your full contacts from <strong>Google Contacts</strong> (Google CSV / vCard <code>.vcf</code>) or{" "}
          <strong>Outlook / Apple</strong> and upload them here to access your whole contact list.
        </p>
        <div className="inline">
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.vcf,text/csv,text/vcard,text/x-vcard"
            style={{ display: "none" }}
            onChange={handleFileImport}
          />
          <button type="button" disabled={busy} onClick={() => fileRef.current?.click()}>
            {busy ? "Importing…" : "Import CSV / vCard (.vcf)"}
          </button>
          <button type="button" className="ghost" disabled={busy} onClick={handleDeviceImport}>
            {supportsContactPicker() ? "Pick from device contacts" : "Device picker (mobile Chrome)"}
          </button>
        </div>
      </div>

      {/* Add single contact manually */}
      <form onSubmit={add} className="card stack">
        <h2>Add contact manually</h2>
        <div className="inline">
          <input
            style={{ flex: 2, minWidth: 160 }}
            placeholder="Contact name"
            value={f.name}
            onChange={(e) => setF({ ...f, name: e.target.value })}
          />
          <select
            aria-label="Relationship"
            style={{ flex: 1, minWidth: 130 }}
            value={f.relation}
            onChange={(e) => setF({ ...f, relation: e.target.value })}
          >
            {RELATIONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>
        <input
          placeholder="Phone (with country code, e.g. +919876543210)"
          inputMode="tel"
          value={f.phone}
          onChange={(e) => setF({ ...f, phone: e.target.value })}
        />
        <input
          placeholder="Email address"
          type="email"
          value={f.email}
          onChange={(e) => setF({ ...f, email: e.target.value })}
        />
        <label className="inline small" style={{ cursor: "pointer" }}>
          <input
            type="checkbox"
            style={{ width: "auto" }}
            checked={f.isTrusted}
            onChange={(e) => setF({ ...f, isTrusted: e.target.checked })}
          />
          <span>Include in Trusted SOS alerts (max 5)</span>
        </label>
        <button type="submit">Add contact</button>
      </form>

      {/* Search & Browse full contact list */}
      <div className="filter-bar">
        <div className="chip-row" role="group" aria-label="Filter contacts">
          {[
            ["ALL", `All (${list.length})`],
            ["TRUSTED", `Trusted SOS (${trustedList.length})`],
            ["DIRECTORY", `Directory (${list.length - trustedList.length})`],
          ].map(([k, lbl]) => (
            <button key={k} type="button" className={`chip ${tab === k ? "active" : ""}`} onClick={() => setTab(k)}>
              {lbl}
            </button>
          ))}
        </div>
        <input
          aria-label="Search contacts"
          style={{ maxWidth: 260 }}
          placeholder="Search name, email, or phone…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {filtered.length === 0 ? (
        <div className="card">
          <p className="muted" style={{ margin: 0 }}>
            {list.length === 0
              ? "No contacts yet. Import your email contacts CSV/vCard or add a contact above."
              : "No contacts match your search or filter."}
          </p>
        </div>
      ) : (
        <ul className="rows">
          {filtered.map((c) => {
            const trusted = c.isTrusted !== false;
            return (
              <li key={c.id}>
                <div>
                  <div className="inline">
                    <strong>{c.name}</strong>
                    {trusted && <span className="pill ok">Trusted SOS</span>}
                    <span className="pill">{c.relation || "Directory"}</span>
                    {c.source && c.source !== "manual" && <span className="pill">{c.source}</span>}
                  </div>
                  <span className="muted small">{[c.phone, c.email].filter(Boolean).join(" · ")}</span>
                </div>
                <div className="end">
                  <button
                    type="button"
                    className={trusted ? "ghost small-btn" : "small-btn"}
                    onClick={() => toggleTrust(c)}
                  >
                    {trusted ? "Remove SOS" : "Set Trusted SOS"}
                  </button>
                  <button type="button" className="ghost small-btn" onClick={() => remove(c.id)}>
                    Delete
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <div className="card" style={{ marginTop: 18 }}>
        <h2>Safe PIN</h2>
        <p className="muted small">
          Triple-tap the page heading on Notes and enter this 4–6 digit PIN to end an active alert.
        </p>
        <div className="inline">
          <input value={safePin} inputMode="numeric" maxLength={6} onChange={(e) => setSafePin(e.target.value)} />
          <button type="button" onClick={savePin}>
            Save PIN
          </button>
        </div>
      </div>

      {MOCK && <p className="muted small" style={{ marginTop: 12 }}>Demo mode: contacts are stored on this device only.</p>}
    </section>
  );
}
