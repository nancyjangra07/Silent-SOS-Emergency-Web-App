import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api, auth, MOCK, pin, socket } from "../api.js";
import Map from "../Map.jsx";

const sec = (ms) => (ms == null ? "n/a" : ms < 60000 ? `${Math.round(ms / 1000)} s` : `${(ms / 60000).toFixed(1)} min`);

export default function Dashboard({ user }) {
  const [list, setList] = useState([]);
  const [health, setHealth] = useState(null);
  const [filter, setFilter] = useState("ALL");
  const [copiedId, setCopiedId] = useState("");
  const [expanded, setExpanded] = useState({});
  const [resolvingId, setResolvingId] = useState("");
  const [pinEntry, setPinEntry] = useState("");
  const [resolveErr, setResolveErr] = useState("");

  useEffect(() => {
    const load = () => api.alerts().then(setList).catch(() => {});
    load();
    api.health().then(setHealth).catch(() => setHealth({ status: "offline" }));

    if (!MOCK && socket) {
      const uid = user?.id || auth.getUser()?.id;
      socket.connect();
      if (uid) socket.emit("join", `user:${uid}`);
      const onUpdate = (updated) => {
        setList((prev) => {
          const exists = prev.some((item) => item.id === updated.id);
          return exists ? prev.map((item) => (item.id === updated.id ? updated : item)) : [updated, ...prev];
        });
      };
      socket.on("alert:update", onUpdate);
      const poll = setInterval(load, 5000);
      return () => {
        clearInterval(poll);
        socket.off("alert:update", onUpdate);
        socket.disconnect();
      };
    }

    const poll = setInterval(load, 3000);
    return () => clearInterval(poll);
  }, [user?.id]);

  const s = useMemo(() => {
    const acked = list.filter((a) => a.ackAt);
    return {
      total: list.length,
      active: list.filter((a) => a.status !== "RESOLVED").length,
      rate: list.length ? Math.round((acked.length / list.length) * 100) : 0,
      avg: acked.length ? acked.reduce((n, a) => n + (a.ackAt - a.triggeredAt), 0) / acked.length : null,
    };
  }, [list]);

  const filtered = useMemo(() => {
    if (filter === "ACTIVE") return list.filter((a) => a.status !== "RESOLVED");
    if (filter === "RESOLVED") return list.filter((a) => a.status === "RESOLVED");
    return list;
  }, [list, filter]);

  const live = list
    .filter((a) => a.status !== "RESOLVED" && a.loc)
    .map((a) => ({ lat: a.loc.lat, lng: a.loc.lng, label: `${a.category || "SOS"} (${a.id})`, live: true }));

  const copyLink = async (id) => {
    const url = `${window.location.origin}/track/${id}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      setTimeout(() => setCopiedId(""), 1800);
    } catch {
      // Clipboard may be unavailable in non-HTTPS contexts
    }
  };

  const exportCsv = () => {
    const headers = ["Alert ID", "Category", "Status", "Triggered At", "Ack By", "Response Time (ms)", "Lat", "Lng"];
    const rows = list.map((a) => [
      a.id,
      a.category || "Silent SOS",
      a.status,
      new Date(a.triggeredAt).toISOString(),
      a.ackBy || "",
      a.responseTimeMs ?? "",
      a.loc?.lat ?? "",
      a.loc?.lng ?? "",
    ]);
    const csv = [headers, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `silent-sos-report-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const submitResolve = async (e) => {
    e.preventDefault();
    setResolveErr("");
    if (MOCK && pinEntry !== pin.get()) return setResolveErr("Incorrect Safe PIN.");
    try {
      const updated = await api.resolve(resolvingId, pinEntry);
      setList((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      if (localStorage.getItem("activeAlert") === resolvingId) {
        localStorage.removeItem("activeAlert");
      }
      setResolvingId("");
      setPinEntry("");
    } catch (error) {
      setResolveErr(error.message || "Incorrect Safe PIN.");
    }
  };

  return (
    <section>
      <div className="page-head">
        <div>
          <h1>Alert dashboard</h1>
          <p className="muted">Live incident monitoring, response metrics, and notification logs.</p>
        </div>
        <span className={`pill ${health?.status === "ok" ? "ok" : health?.status === "demo" ? "accent" : "warn"}`}>
          {health?.status === "ok"
            ? `System Online · ${health.uptimeSec ?? 0}s`
            : health?.status === "demo"
            ? "Local Demo Mode"
            : "Checking Server…"}
        </span>
      </div>

      <dl className="stats">
        <div>
          <dt>Active now</dt>
          <dd>{s.active}</dd>
        </div>
        <div>
          <dt>Total alerts</dt>
          <dd>{s.total}</dd>
        </div>
        <div>
          <dt>Acknowledged</dt>
          <dd>{s.rate}%</dd>
        </div>
        <div>
          <dt>Avg. response</dt>
          <dd>{sec(s.avg)}</dd>
        </div>
      </dl>

      {live.length > 0 && <Map markers={live} height={270} />}

      {resolvingId && (
        <form className="sheet" onSubmit={submitResolve}>
          <strong>Resolve alert {resolvingId}</strong>
          <div className="inline">
            <input
              type="password"
              inputMode="numeric"
              placeholder="Enter Safe PIN"
              value={pinEntry}
              onChange={(e) => setPinEntry(e.target.value)}
            />
            <button type="submit">Confirm safe</button>
            <button
              type="button"
              className="ghost"
              onClick={() => {
                setResolvingId("");
                setPinEntry("");
                setResolveErr("");
              }}
            >
              Cancel
            </button>
          </div>
          {resolveErr && <p className="error">{resolveErr}</p>}
        </form>
      )}

      <div className="filter-bar">
        <div className="chip-row" role="group" aria-label="Filter alerts">
          {[
            ["ALL", "All"],
            ["ACTIVE", "Active"],
            ["RESOLVED", "Resolved"],
          ].map(([k, lbl]) => (
            <button key={k} type="button" className={`chip ${filter === k ? "active" : ""}`} onClick={() => setFilter(k)}>
              {lbl}
            </button>
          ))}
        </div>
        {list.length > 0 && (
          <button type="button" className="ghost small-btn" onClick={exportCsv}>
            Export CSV
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="card">
          <p className="muted" style={{ margin: 0 }}>
            {list.length === 0
              ? "No alerts yet. Hold the + button on the Notes tab for 1.5s to send a test alert."
              : "No alerts match this filter."}
          </p>
        </div>
      ) : (
        <div className="stack">
          {filtered.map((a) => (
            <article key={a.id} className="alert-card">
              <div className="alert-top">
                <div>
                  <div className="inline" style={{ marginBottom: 4 }}>
                    <span className={`status ${a.status}`}>
                      {a.status === "SENT" && <span className="pulse-dot" />}
                      {a.status}
                    </span>
                    <span className="pill">{a.category || "Silent SOS"}</span>
                    {a.battery != null && <span className="pill">Battery {a.battery}%</span>}
                  </div>
                  <strong>{new Date(a.triggeredAt).toLocaleString()}</strong>
                  <div className="muted small">{a.log[a.log.length - 1]?.msg}</div>
                </div>
                <div className="end">
                  <button type="button" className="ghost small-btn" onClick={() => copyLink(a.id)}>
                    {copiedId === a.id ? "Copied!" : "Copy link"}
                  </button>
                  <Link className="link small-btn" to={`/track/${a.id}`}>
                    Open tracker
                  </Link>
                  {a.status !== "RESOLVED" && (
                    <button
                      type="button"
                      className="ghost small-btn"
                      onClick={() => {
                        setResolvingId(a.id);
                        setResolveErr("");
                      }}
                    >
                      Resolve
                    </button>
                  )}
                </div>
              </div>

              {a.notifications?.length > 0 && (
                <div>
                  <button
                    type="button"
                    className="ghost small-btn"
                    onClick={() => setExpanded((prev) => ({ ...prev, [a.id]: !prev[a.id] }))}
                  >
                    {expanded[a.id]
                      ? "Hide notification log"
                      : `Notifications (${a.notifications.length})`}
                  </button>
                  {expanded[a.id] && (
                    <ul className="notif-list" style={{ marginTop: 8 }}>
                      {a.notifications.map((n) => (
                        <li key={n.id}>
                          <span>
                            <strong>{n.contactName}</strong> ({n.channel.toUpperCase()}: {n.recipient})
                          </span>
                          <span className={`pill ${n.status === "failed" ? "alert" : "ok"}`}>{n.status}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
