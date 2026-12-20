import http from "node:http";
import express from "express";
import cors from "cors";
import { Server as SocketIOServer } from "socket.io";
import { createDb } from "./db.js";
import { createAuthRouter } from "./routes/auth.js";
import { createContactsRouter } from "./routes/contacts.js";
import { createAlertsRouter } from "./routes/alerts.js";

export function createApp({
  dbPath = process.env.DB_PATH || "./data/silent-sos.db",
  clientUrl = process.env.CLIENT_URL || "http://localhost:5173",
} = {}) {
  const db = createDb(dbPath);
  const app = express();
  const server = http.createServer(app);

  const allowedOrigins = clientUrl
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, ""))
    .filter(Boolean);

  const corsOptions = {
    origin: (origin, cb) => {
      if (
        !origin ||
        allowedOrigins.includes("*") ||
        allowedOrigins.includes(origin) ||
        process.env.NODE_ENV !== "production"
      ) {
        return cb(null, true);
      }
      return cb(new Error("Origin not allowed by CORS"));
    },
    credentials: true,
  };

  const io = new SocketIOServer(server, { cors: corsOptions });
  io.on("connection", (socket) => {
    socket.on("join", (roomId) => {
      if (typeof roomId === "string" && roomId.trim()) {
        socket.join(roomId.trim());
      }
    });
  });

  app.use(cors(corsOptions));
  app.use(express.json({ limit: "2mb" }));

  app.get("/", (_req, res) => {
    res.json({ service: "Silent SOS Backend", status: "ok", health: "/api/health" });
  });

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", uptimeSec: Math.round(process.uptime()), timestamp: Date.now() });
  });

  app.use("/api/auth", createAuthRouter(db));
  app.use("/api/contacts", createContactsRouter(db));
  app.use("/api/alerts", createAlertsRouter(db, io, allowedOrigins[0] || "http://localhost:5173"));

  app.use((err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  });

  return { app, server, io, db };
}
