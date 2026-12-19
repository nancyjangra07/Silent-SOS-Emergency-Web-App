import { useEffect, useRef, useState } from "react";
import { api, MOCK, pin } from "../api.js";
import { getCurrentLocation } from "../geo.js";

const HOLD_MS = 1500;
const DEFAULT_NOTES = [
  { id: "n1", text: "Pick up printouts", done: false },
  { id: "n2", text: "Return library book", done: false },
  { id: "n3", text: "Call Mum on Sunday", done: true },
];

const loadNotes = () => {
  try {
    return JSON.parse(localStorage.getItem("dailyNotes")) || DEFAULT_NOTES;
  } catch {
    return DEFAULT_NOTES;
  }
};

export default function Sos({ appTitle = "Daily Notes" }) {
  const timer = useRef(null),
    watch = useRef(null),
    taps = useRef([]),
    downAt = useRef(0),
    firedHold = useRef(false);

  const [notes, setNotes] = useState(loadNotes);
  const [composer, setComposer] = useState(false);
  const [draft, setDraft] = useState("");
  const [panel, setPanel] = useState(false);
  const [entry, setEntry] = useState("");
  const [active, setActive] = useState(() => localStorage.getItem("activeAlert"));

  const saveNotes = (next) => {
    setNotes(next);
    localStorage.setItem("dailyNotes", JSON.stringify(next));
  };

  const startWatch = (id) => {
    if (!navigator.geolocation || watch.current != null) return;
    watch.current = navigator.geolocation.watchPosition(
      (p) =>
        api
          .sendLocation(id, { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, t: Date.now() })
          .catch(() => {}),
      () => {},
      { enableHighAccuracy: true, maximumAge: 2000 }
    );
  };

  const fire = async () => {
    firedHold.current = true;
    if (localStorage.getItem("activeAlert")) return;
    const loc = await getCurrentLocation();
    try {
      const a = await api.trigger(loc);
      localStorage.setItem("activeAlert", a.id);
      setActive(a.id);
      startWatch(a.id);
    } catch {
      localStorage.setItem("pendingSos", JSON.stringify({ loc, t: Date.now() }));
    }
  };

  useEffect(() => {
    if (!MOCK) api.me().catch(() => {});
    if (active) {
      api
        .alert(active)
        .then((a) => {
          if (!a || a.status === "RESOLVED") {
            localStorage.removeItem("activeAlert");
            setActive(null);
          } else {
            startWatch(active);
          }
        })
        .catch(() => startWatch(active));
    }
    const retry = () => {
      const raw = localStorage.getItem("pendingSos");
      if (raw) {
        localStorage.removeItem("pendingSos");
        fire();
      }
    };
    const onKey = (e) => {
      const tag = e.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.shiftKey && e.key.toLowerCase() === "s") {
        e.preventDefault();
        fire();
      }
    };
    window.addEventListener("online", retry);
    window.addEventListener("keydown", onKey);
    retry();
    return () => {
      window.removeEventListener("online", retry);
      window.removeEventListener("keydown", onKey);
      if (watch.current != null) navigator.geolocation.clearWatch(watch.current);
    };
  }, []); // eslint-disable-line

  const down = () => {
    downAt.current = Date.now();
    firedHold.current = false;
    timer.current = setTimeout(fire, HOLD_MS);
  };

  const up = () => {
    clearTimeout(timer.current);
    if (!firedHold.current && Date.now() - downAt.current < 400) {
      setComposer((c) => !c);
    }
  };

  const cancelHold = () => {
    clearTimeout(timer.current);
  };

  const addNote = (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    saveNotes([{ id: crypto.randomUUID(), text, done: false }, ...notes]);
    setDraft("");
    setComposer(false);
  };

  const toggleNote = (id) => {
    saveNotes(notes.map((n) => (n.id === id ? { ...n, done: !n.done } : n)));
  };

  const removeNote = (id) => {
    saveNotes(notes.filter((n) => n.id !== id));
  };

  const titleTap = () => {
    const now = Date.now();
    taps.current = [...taps.current.filter((t) => now - t < 700), now];
    if (taps.current.length >= 3) {
      setPanel((p) => !p);
      taps.current = [];
    }
  };

  const resolve = async (e) => {
    e.preventDefault();
    if (entry !== pin.get()) return setEntry("");
    try {
      await api.resolve(active, entry);
      if (watch.current != null) navigator.geolocation.clearWatch(watch.current), (watch.current = null);
      localStorage.removeItem("activeAlert");
      setActive(null);
      setPanel(false);
      setEntry("");
    } catch {
      setEntry("");
    }
  };

  const today = new Date().toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });

  return (
    <section className="notes">
      <div className="notes-header">
        <div>
          <h1 onClick={titleTap}>{appTitle || "Daily Notes"}</h1>
          <p className="muted">{today}</p>
        </div>
        <span className="pill">{notes.filter((n) => !n.done).length} remaining</span>
      </div>

      {composer && (
        <form onSubmit={addNote} className="sheet">
          <input
            placeholder="Write a quick note…"
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <div className="inline">
            <button type="submit" className="small-btn">
              Save note
            </button>
            <button type="button" className="ghost small-btn" onClick={() => setComposer(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}

      <ul className="note-list">
        {notes.map((n) => (
          <li key={n.id} className={`note-item ${n.done ? "done" : ""}`}>
            <label>
              <input type="checkbox" checked={n.done} onChange={() => toggleNote(n.id)} />
              <span>{n.text}</span>
            </label>
            <button type="button" className="ghost small-btn" aria-label={`Delete ${n.text}`} onClick={() => removeNote(n.id)}>
              ×
            </button>
          </li>
        ))}
      </ul>

      {/* Short tap adds a note. Hold ~1.5s (or press Shift+S) to trigger Silent SOS with zero sound or visual change. */}
      <button
        className="fab"
        aria-label="Add note"
        onPointerDown={down}
        onPointerUp={up}
        onPointerLeave={cancelHold}
        onPointerCancel={cancelHold}
        onContextMenu={(e) => e.preventDefault()}
      >
        +
      </button>

      {panel && (
        <form className="sheet" onSubmit={resolve}>
          <label htmlFor="pin">{active ? "Enter your safe PIN to end the alert" : "No active alert right now"}</label>
          <input
            id="pin"
            type="password"
            inputMode="numeric"
            placeholder="Safe PIN"
            value={entry}
            onChange={(e) => setEntry(e.target.value)}
            disabled={!active}
          />
          <button disabled={!active}>End alert</button>
        </form>
      )}
    </section>
  );
}
