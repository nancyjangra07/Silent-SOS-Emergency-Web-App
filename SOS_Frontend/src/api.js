// All server access lives here. With no VITE_API_URL the app runs in demo
// mode on localStorage, so the UI works before the backend exists.
import { io } from "socket.io-client";
const BASE = (import.meta.env.VITE_API_URL || "").trim().replace(/\/+$/, "");
export const MOCK = !BASE;

const get = (k, d) => {
  try {
    return JSON.parse(localStorage.getItem(k)) ?? d;
  } catch {
    return d;
  }
};
const set = (k, v) => localStorage.setItem(k, JSON.stringify(v));

const req = async (path, method = "GET", body) => {
  const token = localStorage.getItem("token") || "";
  let r;
  try {
    r = await fetch(BASE + path, {
      method,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
  } catch {
    throw new Error(
      `Cannot reach backend (${BASE}). Verify VITE_API_URL, that the Render server is awake, and Render CLIENT_URL matches this site.`
    );
  }
  const text = await r.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!r.ok) {
    if (r.status === 401 && token && !path.startsWith("/api/auth/login")) {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
    }
    throw new Error(data?.error || text || `Request failed (${r.status})`);
  }
  return data;
};

const patch = (id, fn) => {
  const all = get("alerts", []).map((a) => (a.id === id ? fn(a) : a));
  set("alerts", all);
  return all.find((a) => a.id === id);
};

export const socket = MOCK ? null : io(BASE, { autoConnect: false });

export const getBatteryLevel = async () => {
  try {
    if (navigator.getBattery) {
      const b = await navigator.getBattery();
      return Math.round(b.level * 100);
    }
  } catch {
    // Battery API unsupported
  }
  return null;
};

const readSavedAccounts = () => get("savedAccounts", []);
const writeSavedAccounts = (list) => set("savedAccounts", list);

export const auth = {
  getToken: () => localStorage.getItem("token") || "",
  getUser: () => get("user", null),
  getSavedAccounts: () => readSavedAccounts(),
  setSession: ({ token, user }) => {
    localStorage.setItem("token", token);
    set("user", user);
    if (user?.safePin) set("safePin", user.safePin);
    if (user?.id) {
      const others = readSavedAccounts().filter((a) => a.user?.id !== user.id);
      writeSavedAccounts([{ token, user }, ...others]);
    }
  },
  switchAccount: (userId) => {
    const target = readSavedAccounts().find((a) => a.user?.id === userId);
    if (!target) return null;
    localStorage.removeItem("activeAlert");
    localStorage.setItem("token", target.token);
    set("user", target.user);
    if (target.user?.safePin) set("safePin", target.user.safePin);
    return target.user;
  },
  removeSavedAccount: (userId) => {
    const next = readSavedAccounts().filter((a) => a.user?.id !== userId);
    writeSavedAccounts(next);
    return next;
  },
  clear: () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    localStorage.removeItem("activeAlert");
  },
};

export const prefs = {
  getCategory: () => get("sosCategory", "Silent SOS"),
  setCategory: (c) => set("sosCategory", c),
  getRegion: () => get("sosRegion", "IN"),
  setRegion: (r) => set("sosRegion", r),
  getCheckIn: () => get("checkInTarget", null),
  setCheckIn: (data) => (data ? set("checkInTarget", data) : localStorage.removeItem("checkInTarget")),
};

export const api = {
  health: async () => (MOCK ? { status: "demo", uptimeSec: 0 } : req("/api/health")),
  register: async (payload) => {
    const res = await req("/api/auth/register", "POST", payload);
    auth.setSession(res);
    return res;
  },
  login: async (payload) => {
    const res = await req("/api/auth/login", "POST", payload);
    auth.setSession(res);
    return res;
  },
  demoLogin: async () => {
    const res = await req("/api/auth/demo", "POST");
    auth.setSession(res);
    return res;
  },
  me: async () => {
    if (MOCK) return { id: "demo", name: "Demo User", safePin: pin.get() };
    const user = await req("/api/auth/me");
    set("user", user);
    if (user?.safePin) set("safePin", user.safePin);
    return user;
  },
  contacts: async () => (MOCK ? get("contacts", []) : req("/api/contacts")),
  saveContacts: async (c) => (MOCK ? set("contacts", c) : req("/api/contacts", "PUT", c)),
  importContacts: async (contacts, source = "import") => {
    if (!MOCK) return req("/api/contacts/import", "POST", { contacts, source });
    const existing = get("contacts", []);
    const seenEmails = new Set(existing.map((c) => (c.email || "").trim().toLowerCase()).filter(Boolean));
    const seenPhones = new Set(existing.map((c) => (c.phone || "").replace(/[^\d+]/g, "")).filter(Boolean));
    let added = 0;
    let skipped = 0;
    const next = [...existing];
    for (const c of contacts) {
      const ek = (c.email || "").trim().toLowerCase();
      const pk = (c.phone || "").replace(/[^\d+]/g, "");
      if ((ek && seenEmails.has(ek)) || (pk && seenPhones.has(pk))) {
        skipped++;
        continue;
      }
      if (ek) seenEmails.add(ek);
      if (pk) seenPhones.add(pk);
      next.push({ ...c, id: crypto.randomUUID(), isTrusted: false, source });
      added++;
    }
    set("contacts", next);
    return { added, skipped, contacts: next };
  },
  toggleTrust: async (id, isTrusted) => {
    if (!MOCK) return req(`/api/contacts/${id}/trust`, "PATCH", { isTrusted });
    const list = get("contacts", []);
    const trustedCount = list.filter((c) => c.isTrusted !== false).length;
    const target = list.find((c) => c.id === id);
    if (isTrusted && target && target.isTrusted === false && trustedCount >= 5) {
      throw new Error("You can have at most 5 Trusted SOS contacts.");
    }
    const next = list.map((c) => (c.id === id ? { ...c, isTrusted } : c));
    set("contacts", next);
    return next;
  },
  trigger: async (loc, opts = {}) => {
    const battery = opts.battery ?? (await getBatteryLevel());
    const category = opts.category || prefs.getCategory();
    if (!MOCK) return req("/api/alerts", "POST", { loc, category, battery });
    const t = Date.now();
    const a = {
      id: "A" + t,
      userName: "Demo User",
      status: "SENT",
      category,
      battery,
      triggeredAt: t,
      loc,
      path: loc ? [loc] : [],
      log: [{ t, msg: `${category} triggered and sent to contacts` }],
      notifications: [],
    };
    set("alerts", [a, ...get("alerts", [])]);
    return a;
  },
  sendLocation: async (id, loc) =>
    MOCK
      ? patch(id, (a) => ({ ...a, loc, path: [...(a.path || []), loc] }))
      : req(`/api/alerts/${id}/location`, "POST", { loc }),
  acknowledge: async (id, who = "Contact", eta = "") =>
    MOCK
      ? patch(id, (a) =>
          a.status !== "SENT"
            ? a
            : {
                ...a,
                status: "ACKNOWLEDGED",
                ackAt: Date.now(),
                ackBy: who,
                ackEta: eta || null,
                responseTimeMs: Date.now() - a.triggeredAt,
                log: [...a.log, { t: Date.now(), msg: eta ? `${who} is on the way (ETA: ${eta})` : `${who} is on the way` }],
              }
        )
      : req(`/api/alerts/${id}/ack`, "POST", { who, eta }),
  resolve: async (id, safePin) =>
    MOCK
      ? patch(id, (a) => ({
          ...a,
          status: "RESOLVED",
          resolvedAt: Date.now(),
          log: [...a.log, { t: Date.now(), msg: "Resolved by user" }],
        }))
      : req(`/api/alerts/${id}/resolve`, "POST", safePin !== undefined ? { pin: safePin } : undefined),
  alert: async (id) => (MOCK ? get("alerts", []).find((a) => a.id === id) : req(`/api/alerts/${id}`)),
  alerts: async () => (MOCK ? get("alerts", []) : req("/api/alerts")),
};

export const pin = {
  get: () => get("safePin", "1234"),
  set: async (p) => {
    set("safePin", p);
    if (!MOCK && auth.getToken()) {
      await req("/api/auth/pin", "PUT", { safePin: p });
    }
  },
};
