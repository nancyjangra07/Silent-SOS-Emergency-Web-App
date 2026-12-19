import { useEffect, useState } from "react";
import { api, prefs } from "../api.js";
import { getCurrentLocation } from "../geo.js";

const HELPLINES = {
  IN: {
    label: "India",
    numbers: [
      { name: "National Emergency (Police / Fire / Med)", num: "112" },
      { name: "Women Helpline", num: "1091" },
      { name: "Ambulance", num: "108" },
      { name: "Cyber Crime Helpline", num: "1930" },
    ],
  },
  GLOBAL: {
    label: "Global / EU",
    numbers: [
      { name: "Universal Emergency", num: "112" },
      { name: "Local Police / Medical", num: "911" },
    ],
  },
  US: {
    label: "USA / Canada",
    numbers: [
      { name: "Emergency (Police / Fire / EMS)", num: "911" },
      { name: "Suicide & Crisis Lifeline", num: "988" },
      { name: "Domestic Violence Hotline", num: "18007997233" },
    ],
  },
  UK: {
    label: "United Kingdom",
    numbers: [
      { name: "Emergency Services", num: "999" },
      { name: "Non-Emergency Medical", num: "111" },
      { name: "Non-Emergency Police", num: "101" },
    ],
  },
};

const CATEGORIES = ["Silent SOS", "Harassment / Threat", "Medical Distress", "Domestic Safety"];

const formatCountdown = (ms) => {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
};

export default function Safety() {
  const [region, setRegion] = useState(() => prefs.getRegion());
  const [category, setCategory] = useState(() => prefs.getCategory());
  const [checkIn, setCheckIn] = useState(() => prefs.getCheckIn());
  const [now, setNow] = useState(() => Date.now());
  const [loc, setLoc] = useState(null);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    getCurrentLocation().then(setLoc);
    const tick = setInterval(() => {
      setNow(Date.now());
      setCheckIn(prefs.getCheckIn());
    }, 1000);
    return () => clearInterval(tick);
  }, []);

  const startCheckIn = (minutes) => {
    const target = { minutes, expiresAt: Date.now() + minutes * 60_000 };
    prefs.setCheckIn(target);
    setCheckIn(target);
    setMsg(`Walk-With-Me timer set for ${minutes} min. Return to Notes to keep your screen disguised.`);
  };

  const stopCheckIn = () => {
    prefs.setCheckIn(null);
    setCheckIn(null);
    setMsg("Checked in safely. Timer stopped.");
  };

  const sendQuickSos = async (cat) => {
    if (localStorage.getItem("activeAlert")) {
      return setMsg("An SOS alert is already active. Check Dashboard or triple-tap Daily Notes to resolve.");
    }
    const here = await getCurrentLocation();
    const alert = await api.trigger(here, { category: cat });
    localStorage.setItem("activeAlert", alert.id);
    setMsg(`${cat} sent silently. Open Dashboard to share or track.`);
  };

  const copyMyLocation = async () => {
    const here = loc || (await getCurrentLocation());
    if (!here) return setMsg("Location permission is disabled or unavailable.");
    setLoc(here);
    const link = `https://www.google.com/maps?q=${here.lat},${here.lng}`;
    try {
      await navigator.clipboard.writeText(link);
      setMsg("Current Google Maps location link copied.");
    } catch {
      setMsg(`Location: ${here.lat.toFixed(5)}, ${here.lng.toFixed(5)}`);
    }
  };

  const nearbyUrl = (query) =>
    loc
      ? `https://www.google.com/maps/search/${encodeURIComponent(query)}/@${loc.lat},${loc.lng},14z`
      : `https://www.google.com/maps/search/${encodeURIComponent(query + " near me")}`;

  const remaining = checkIn ? checkIn.expiresAt - now : 0;

  return (
    <section>
      <div className="page-head">
        <div>
          <h1>Safety Hub</h1>
          <p className="muted">Check-in timers, regional emergency helplines, and nearby safe places.</p>
        </div>
        <span className={`pill ${checkIn ? "warn" : "ok"}`}>
          {checkIn ? "Check-In Active" : "Ready"}
        </span>
      </div>

      {msg && (
        <div className="card" role="status">
          <strong>{msg}</strong>
        </div>
      )}

      <div className="safety-grid">
        {/* Walk-With-Me Check-In Timer */}
        <article className="card">
          <h2>Check-in timer</h2>
          <p className="muted small">
            Going on a late commute? If you do not tap <strong>I&apos;m Safe</strong> before the countdown ends, a
            Silent SOS is sent automatically.
          </p>
          {checkIn ? (
            <>
              <div className="timer-display">{formatCountdown(remaining)}</div>
              <div className="inline">
                <button type="button" className="ok-btn" onClick={stopCheckIn}>
                  I&apos;m Safe
                </button>
                <button type="button" className="ghost" onClick={() => startCheckIn(checkIn.minutes)}>
                  Reset ({checkIn.minutes}m)
                </button>
              </div>
            </>
          ) : (
            <div className="inline">
              {[5, 15, 30].map((m) => (
                <button key={m} type="button" className="ghost" onClick={() => startCheckIn(m)}>
                  {m} min
                </button>
              ))}
            </div>
          )}
        </article>

        {/* Nearby Safe Places & Quick Share */}
        <article className="card">
          <h2>Nearby safe places</h2>
          <p className="muted small">
            Open map directions to nearby help or copy your current GPS coordinates.
          </p>
          <div className="stack">
            <a className="link ghost" href={nearbyUrl("police station")} target="_blank" rel="noreferrer">
              Nearest police station
            </a>
            <a className="link ghost" href={nearbyUrl("hospital emergency")} target="_blank" rel="noreferrer">
              Nearest hospital / ER
            </a>
            <button type="button" onClick={copyMyLocation}>
              Copy my GPS pin
            </button>
          </div>
        </article>

        {/* Regional Helplines */}
        <article className="card">
          <div className="inline" style={{ justifyContent: "space-between", marginBottom: 6 }}>
            <h2 style={{ margin: 0 }}>Emergency helplines</h2>
            <select
              aria-label="Emergency helpline region"
              style={{ width: "auto" }}
              value={region}
              onChange={(e) => {
                setRegion(e.target.value);
                prefs.setRegion(e.target.value);
              }}
            >
              {Object.entries(HELPLINES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>
          <div className="helpline-list">
            {HELPLINES[region].numbers.map((h) => (
              <div key={h.num} className="helpline-row">
                <div>
                  <strong className="mono">{h.num}</strong>
                  <div className="muted small">{h.name}</div>
                </div>
                <a className="link small-btn" href={`tel:${h.num}`}>
                  Call
                </a>
              </div>
            ))}
          </div>
        </article>

        {/* Threat Preset & Stealth Gestures */}
        <article className="card">
          <h2>Alert preset</h2>
          <p className="muted small">
            Tag sent when you hold <code className="mono">+</code> for 1.5s or press <code className="mono">Shift+S</code> on Notes.
          </p>
          <div className="stack">
            <select
              aria-label="Default SOS category"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                prefs.setCategory(e.target.value);
                setMsg(`Default alert tag set to "${e.target.value}".`);
              }}
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <button type="button" className="danger-btn" onClick={() => sendQuickSos(category)}>
              Send {category} now
            </button>
          </div>
          <p className="muted small">
            Triple-tap the <strong>Daily notes</strong> heading and enter your Safe PIN to end an active alert.
          </p>
        </article>
      </div>
    </section>
  );
}
