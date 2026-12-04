import "dotenv/config";
import { createServer } from "node:http";
import express from "express";
import { Server } from "socket.io";
import type { ClientToServerEvents, ServerToClientEvents } from "@meetbrief/shared";

const parsePort = (value: string | undefined): number => {
  const port = Number(value ?? "3001");
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PORT: ${String(value)}`);
  }
  return port;
};

const PORT = parsePort(process.env.PORT);

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "32kb" }));

// Foundation readiness endpoint only. Product APIs are added in A1.
app.get("/api/health", (_request, response) => {
  response.json({ success: true, data: { status: "ok" } });
});

const httpServer = createServer(app);

// Same-origin deployment: no CORS needed. In development, Vite proxies
// /api and /socket.io (including WebSocket upgrades) to this server.
const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
  serveClient: false,
});

// Transport-level listener only. Product socket events are added in A1/A2.
io.on("connection", (socket) => {
  console.log(`[socket] connected ${socket.id}`);
  socket.on("disconnect", (reason) => {
    console.log(`[socket] disconnected ${socket.id} (${reason})`);
  });
});

httpServer.listen(PORT, () => {
  console.log(`[backend] listening on http://localhost:${PORT}`);
});

const shutdown = (signal: NodeJS.Signals): void => {
  console.log(`[backend] received ${signal}, shutting down`);
  io.close();
  httpServer.close((error) => {
    if (error) {
      console.error("[backend] shutdown failed", error);
      process.exitCode = 1;
    }
    process.exit();
  });
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
