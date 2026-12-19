import { useState } from "react";
import { api } from "../api.js";

export default function Auth({ onAuth }) {
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ name: "", email: "", phone: "", password: "", safePin: "1234" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      const session =
        mode === "register"
          ? await api.register(form)
          : await api.login({ email: form.email, password: form.password });
      onAuth(session.user);
    } catch (error) {
      setErr(error.message || "Authentication failed.");
    } finally {
      setBusy(false);
    }
  };

  const demo = async () => {
    setErr("");
    setBusy(true);
    try {
      const session = await api.demoLogin();
      onAuth(session.user);
    } catch (error) {
      setErr(error.message || "Could not start demo session.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="shell auth-shell">
      <main>
        <div className="hero-card">
          <h1>Daily Notes</h1>
          <p className="muted">
            {mode === "register"
              ? "Create an account to save your trusted contacts and Safe PIN."
              : "Sign in to access your notes, trusted contacts, and alert dashboard."}
          </p>

          <div className="segmented" role="tablist" aria-label="Authentication mode">
            <button
              type="button"
              className={mode === "login" ? "active" : ""}
              onClick={() => {
                setErr("");
                setMode("login");
              }}
            >
              Sign in
            </button>
            <button
              type="button"
              className={mode === "register" ? "active" : ""}
              onClick={() => {
                setErr("");
                setMode("register");
              }}
            >
              Create account
            </button>
          </div>

          <form onSubmit={submit} className="stack">
            {mode === "register" && (
              <>
                <input
                  placeholder="Full name"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
                <input
                  placeholder="Phone (optional, with country code)"
                  inputMode="tel"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </>
            )}
            <input
              placeholder="Email address"
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
            <input
              placeholder="Password (6+ characters)"
              type="password"
              required
              minLength={6}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
            {mode === "register" && (
              <input
                placeholder="Safe PIN (4-6 digits, default 1234)"
                inputMode="numeric"
                maxLength={6}
                value={form.safePin}
                onChange={(e) => setForm({ ...form, safePin: e.target.value })}
              />
            )}
            <button disabled={busy}>
              {busy ? "Please wait…" : mode === "register" ? "Create account" : "Sign in"}
            </button>
            {err && (
              <p className="error" role="alert">
                {err}
              </p>
            )}
          </form>

          <div className="divider">
            <span>or</span>
          </div>

          <button type="button" className="ghost full" disabled={busy} onClick={demo}>
            Use quick demo account
          </button>
        </div>
      </main>
    </div>
  );
}
