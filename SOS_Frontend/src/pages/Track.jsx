import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { api, socket, MOCK } from "../api.js";
import Map from "../Map.jsx";

const label = { SENT: "Needs help", ACKNOWLEDGED: "Help is on the way", RESOLVED: "Resolved: they are safe" };
const ETAS = ["5 min", "10 min", "15 min", "20+ min"];

export default function Track() {
  const { id } = useParams();
  const [a, setA] = useState(null);
  const [err, setErr] = useState("");
  const [who, setWho] = useState("");
  const [eta, setEta] = useState("10 min");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const load = () =>
      api
        .alert(id)
        .then((x) => (x ? setA(x) : setErr("This link is invalid or has expired.")))
        .catch(() => setErr("This link is invalid or has expired."));
    load();
    if (!MOCK && socket) {
      socket.connect();
      socket.emit("join", id);
      socket.on("alert:update", setA);
    }
    const poll = setInterval(load, 3000);
    return () => {
      clearInterval(poll);
      if (!MOCK && socket) {
        socket.off("alert:update");
        socket.disconnect();
      }
    };
  }, [id]);

  if (err)
    return (
      <div className="shell">
        <main>
          <div className="card">
            <h1>Link unavailable</h1>
            <p className="muted">{err}</p>
          </div>
        </main>
      </div>
    );

  if (!a)
    return (
      <div className="shell">
        <main>
          <p className="muted">Loading live emergency feed…</p>
        </main>
      </div>
    );

  const open = a.status !== "RESOLVED";
  const copyCoords = async () => {
    if (!a.loc) return;
    try {
      await navigator.clipboard.writeText(`${a.loc.lat.toFixed(6)}, ${a.loc.lng.toFixed(6)}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="shell track">
      <main>
        <div className="card">
          <div className="badge-row">
            <span className={`status ${a.status}`}>
              {a.status === "SENT" && <span className="pulse-dot" />}
              {label[a.status]}
            </span>
            <span className="pill">{a.category || "Silent SOS"}</span>
            {a.battery != null && <span className="pill">Battery {a.battery}%</span>}
          </div>

          <h1>{a.userName ? `Live location · ${a.userName}` : "Live location"}</h1>
          <p className="muted small">
            Triggered {new Date(a.triggeredAt).toLocaleString()}
            {a.ackBy ? ` · Acknowledged by ${a.ackBy}${a.ackEta ? ` (ETA: ${a.ackEta})` : ""}` : ""}
          </p>

          {a.loc ? (
            <Map
              height={340}
              markers={[{ lat: a.loc.lat, lng: a.loc.lng, label: "Last known position", live: open }]}
              path={a.path || []}
            />
          ) : (
            <p className="muted">Waiting for the first location fix…</p>
          )}

          {a.loc && (
            <div className="inline" style={{ justifyContent: "space-between", marginBottom: 12 }}>
              <span className="muted small">
                Updated {new Date(a.loc.t).toLocaleTimeString()} · ±{Math.round(a.loc.acc || 0)} m ·{" "}
                {a.loc.lat.toFixed(5)}, {a.loc.lng.toFixed(5)}
              </span>
              <button type="button" className="ghost small-btn" onClick={copyCoords}>
                {copied ? "Copied!" : "Copy GPS"}
              </button>
            </div>
          )}

          {a.status === "SENT" && (
            <div className="sheet" style={{ marginTop: 8 }}>
              <strong>Respond to alert</strong>
              <div className="inline">
                <input
                  style={{ flex: 2, minWidth: 160 }}
                  placeholder="Your name (e.g. Mom)"
                  value={who}
                  onChange={(e) => setWho(e.target.value)}
                />
                <select
                  aria-label="Estimated arrival time"
                  style={{ flex: 1, minWidth: 110 }}
                  value={eta}
                  onChange={(e) => setEta(e.target.value)}
                >
                  {ETAS.map((opt) => (
                    <option key={opt} value={opt}>
                      ETA: {opt}
                    </option>
                  ))}
                </select>
              </div>
              <button className="big" onClick={() => api.acknowledge(id, who.trim() || "Contact", eta).then(setA)}>
                I&apos;m on my way
              </button>
            </div>
          )}

          {a.loc && (
            <div className="inline" style={{ marginTop: 12 }}>
              <a
                className="ghost link"
                href={`https://www.google.com/maps/dir/?api=1&destination=${a.loc.lat},${a.loc.lng}`}
                target="_blank"
                rel="noreferrer"
              >
                Open Google Maps Directions
              </a>
            </div>
          )}
        </div>

        <h2>Activity timeline</h2>
        <ul className="log">
          {[...a.log].reverse().map((l, i) => (
            <li key={i}>
              <time>{new Date(l.t).toLocaleTimeString()}</time> {l.msg}
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
