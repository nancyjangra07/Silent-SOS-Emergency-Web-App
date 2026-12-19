import "dotenv/config";
import { createApp } from "./app.js";

const PORT = Number(process.env.PORT || 4000);
const { server, db } = createApp();

server.listen(PORT, () => {
  console.log(`Silent SOS backend listening on http://localhost:${PORT}`);
});

const shutdown = (signal) => {
  console.log(`${signal} received, shutting down gracefully...`);
  server.close(() => {
    db.close();
    process.exit(0);
  });
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
