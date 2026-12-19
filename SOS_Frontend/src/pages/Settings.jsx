import { useState } from "react";
import { api, auth, MOCK } from "../api.js";
import { ACCENTS, BACKGROUNDS, DEFAULT_APPEARANCE, TITLES } from "../appearance.js";

export default function Settings({ user, onAuth, onSignOut, appearance, onAppearance }) {
  const [saved, setSaved] = useState(() => auth.getSavedAccounts());
  const [showAdd, setShowAdd] = useState(false);
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ name: "", email: "", phone: "", password: "", safePin: "1234" });
  const [msg, setMsg] = useState({ text: "", ok: true });
  const [busy, setBusy] = useState(false);

  const refreshSaved = () => setSaved(auth.getSavedAccounts());

  const handleSwitch = (id) => {
    const nextUser = auth.switchAccount(id);
    if (!nextUser) return;
    onAuth(nextUser);
    refreshSaved();
    setMsg({ text: `Switched to ${nextUser.name} (${nextUser.email}).`, ok: true });
  };

  const handleRemoveSaved = (id) => {
    setSaved(auth.removeSavedAccount(id));
  };

  const submitAccount = async (e) => {
    e.preventDefault();
    setMsg({ text: "", ok: true });
    setBusy(true);
    try {
      const session =
        mode === "register"
          ? await api.register(form)
          : await api.login({ email: form.email, password: form.password });
      onAuth(session.user);
      refreshSaved();
      setShowAdd(false);
      setForm({ name: "", email: "", phone: "", password: "", safePin: "1234" });
      setMsg({ text: `Signed in as ${session.user.name}.`, ok: true });
    } catch (error) {
      setMsg({ text: error.message || "Could not sign in.", ok: false });
    } finally {
      setBusy(false);
    }
  };

  const switchDemo = async () => {
    setBusy(true);
    try {
      const session = await api.demoLogin();
      onAuth(session.user);
      refreshSaved();
      setShowAdd(false);
      setMsg({ text: `Switched to ${session.user.name}.`, ok: true });
    } catch (error) {
      setMsg({ text: error.message || "Could not switch to demo account.", ok: false });
    } finally {
      setBusy(false);
    }
  };

  const updateApp = (patch) => {
    onAppearance({ ...appearance, ...patch });
  };

  const otherAccounts = saved.filter((a) => a.user?.id !== user?.id);

  return (
    <section>
      <div className="page-head">
        <div>
          <h1>Settings</h1>
          <p className="muted">Switch accounts and customize how the app looks.</p>
        </div>
      </div>

      {msg.text && (
        <div className="card" style={{ marginBottom: 14 }} role="status">
          <span className={msg.ok ? "success" : "error"}>{msg.text}</span>
        </div>
      )}

      <div className="safety-grid">
        {/* Account Switcher */}
        <article className="card">
          <h2>Account</h2>
          {MOCK ? (
            <p className="muted small">
              Running in local demo mode (no backend connected). Configure <code>VITE_API_URL</code> to sign in and
              switch between multiple user accounts.
            </p>
          ) : (
            <>
              {user && (
                <div className="helpline-row" style={{ marginTop: 10 }}>
                  <div>
                    <strong>{user.name}</strong>
                    <div className="muted small">{[user.email, user.phone].filter(Boolean).join(" · ")}</div>
                  </div>
                  <span className="pill ok">Active</span>
                </div>
              )}

              {otherAccounts.length > 0 && (
                <div style={{ marginTop: 14 }}>
                  <p className="muted small" style={{ marginBottom: 6 }}>
                    Saved accounts on this browser
                  </p>
                  <div className="helpline-list" style={{ marginTop: 0 }}>
                    {otherAccounts.map((acc) => (
                      <div key={acc.user.id} className="helpline-row">
                        <div>
                          <strong>{acc.user.name}</strong>
                          <div className="muted small">{acc.user.email}</div>
                        </div>
                        <div className="inline">
                          <button type="button" className="small-btn" onClick={() => handleSwitch(acc.user.id)}>
                            Switch
                          </button>
                          <button
                            type="button"
                            className="ghost small-btn"
                            aria-label={`Remove ${acc.user.email}`}
                            onClick={() => handleRemoveSaved(acc.user.id)}
                          >
                            ×
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="inline" style={{ marginTop: 14 }}>
                <button type="button" className="ghost" onClick={() => setShowAdd((s) => !s)}>
                  {showAdd ? "Close" : "Add / switch account"}
                </button>
                <button type="button" className="ghost" onClick={onSignOut}>
                  Sign out
                </button>
              </div>

              {showAdd && (
                <div className="sheet">
                  <div className="segmented" style={{ margin: 0 }}>
                    <button
                      type="button"
                      className={mode === "login" ? "active" : ""}
                      onClick={() => setMode("login")}
                    >
                      Sign in
                    </button>
                    <button
                      type="button"
                      className={mode === "register" ? "active" : ""}
                      onClick={() => setMode("register")}
                    >
                      Create account
                    </button>
                  </div>
                  <form onSubmit={submitAccount} className="stack" style={{ margin: "6px 0 0" }}>
                    {mode === "register" && (
                      <>
                        <input
                          placeholder="Full name"
                          required
                          value={form.name}
                          onChange={(e) => setForm({ ...form, name: e.target.value })}
                        />
                        <input
                          placeholder="Phone (optional)"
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
                      placeholder="Password (6+ chars)"
                      type="password"
                      required
                      minLength={6}
                      value={form.password}
                      onChange={(e) => setForm({ ...form, password: e.target.value })}
                    />
                    {mode === "register" && (
                      <input
                        placeholder="Safe PIN (4-6 digits)"
                        inputMode="numeric"
                        maxLength={6}
                        value={form.safePin}
                        onChange={(e) => setForm({ ...form, safePin: e.target.value })}
                      />
                    )}
                    <button disabled={busy}>
                      {busy ? "Please wait…" : mode === "register" ? "Create & switch" : "Sign in & switch"}
                    </button>
                  </form>
                  <button type="button" className="ghost full" disabled={busy} onClick={switchDemo}>
                    Switch to Demo Account
                  </button>
                </div>
              )}
            </>
          )}
        </article>

        {/* Appearance Customization */}
        <article className="card">
          <h2>Page appearance</h2>

          <div className="stack">
            <div>
              <p className="small muted" style={{ marginBottom: 6 }}>
                Theme mode
              </p>
              <div className="segmented-3" role="group" aria-label="Theme mode">
                {[
                  ["system", "System"],
                  ["light", "Light"],
                  ["dark", "Dark"],
                ].map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className={appearance.theme === id ? "active" : ""}
                    onClick={() => updateApp({ theme: id })}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="small muted" style={{ marginBottom: 6 }}>
                Light theme page color
              </p>
              <div className="swatch-row">
                {BACKGROUNDS.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    className={`swatch ${appearance.background === b.id ? "active" : ""}`}
                    onClick={() => updateApp({ background: b.id, theme: "light" })}
                  >
                    <span
                      className="swatch-dot"
                      style={{ background: b.hex, border: "1px solid var(--line-strong)" }}
                    />
                    <span>{b.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="small muted" style={{ marginBottom: 6 }}>
                Accent color
              </p>
              <div className="swatch-row">
                {ACCENTS.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    className={`swatch ${appearance.accent === a.id ? "active" : ""}`}
                    onClick={() => updateApp({ accent: a.id })}
                  >
                    <span className="swatch-dot" style={{ background: a.hex }} />
                    <span>{a.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="small muted" style={{ marginBottom: 6 }}>
                Text size
              </p>
              <div className="segmented" style={{ margin: 0 }}>
                <button
                  type="button"
                  className={appearance.size === "normal" ? "active" : ""}
                  onClick={() => updateApp({ size: "normal" })}
                >
                  Normal
                </button>
                <button
                  type="button"
                  className={appearance.size === "large" ? "active" : ""}
                  onClick={() => updateApp({ size: "large" })}
                >
                  Large
                </button>
              </div>
            </div>

            <div>
              <p className="small muted" style={{ marginBottom: 6 }}>
                Cover / page title
              </p>
              <div className="chip-row" style={{ marginBottom: 8 }}>
                {TITLES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={`chip ${appearance.appTitle === t ? "active" : ""}`}
                    onClick={() => updateApp({ appTitle: t })}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <input
                aria-label="Custom page title"
                placeholder="Custom title"
                value={appearance.appTitle}
                onChange={(e) => updateApp({ appTitle: e.target.value })}
              />
            </div>

            <button
              type="button"
              className="ghost"
              onClick={() => {
                onAppearance(DEFAULT_APPEARANCE);
                setMsg({ text: "Appearance reset to defaults.", ok: true });
              }}
            >
              Reset appearance
            </button>
          </div>
        </article>
      </div>
    </section>
  );
}
