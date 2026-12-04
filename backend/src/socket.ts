import type { Server as HttpServer } from "node:http";
import type { PrismaClient } from "@prisma/client";
import { Server } from "socket.io";
import type { ClientToServerEvents, ServerToClientEvents } from "@meetbrief/shared";
import { parseCookies } from "./lib/cookies.js";
import { findWorkspaceByToken, SESSION_COOKIE_NAME } from "./services/workspaces.js";

export interface SocketData {
  workspaceId?: string;
}

export const createSocketServer = (
  httpServer: HttpServer,
  prisma: PrismaClient,
): Server<ClientToServerEvents, ServerToClientEvents> => {
  // Same-origin deployment: no CORS needed. In development, Vite proxies
  // /api and /socket.io (including WebSocket upgrades) to this server.
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    serveClient: false,
  });

  // Resolve the workspace session once per connection. Stage A2 socket
  // handlers must reject events when socket.data.workspaceId is unset.
  io.use((socket, next) => {
    const token = parseCookies(socket.request.headers.cookie)[SESSION_COOKIE_NAME];
    if (!token) {
      next();
      return;
    }

    findWorkspaceByToken(prisma, token)
      .then((workspace) => {
        if (workspace) {
          (socket.data as SocketData).workspaceId = workspace.id;
        }
        next();
      })
      .catch((error: unknown) => {
        next(error instanceof Error ? error : new Error("Socket session lookup failed"));
      });
  });

  // Transport-level listener only. Product socket events are added in A2.
  io.on("connection", (socket) => {
    console.log(`[socket] connected ${socket.id}`);
    socket.on("disconnect", (reason) => {
      console.log(`[socket] disconnected ${socket.id} (${reason})`);
    });
  });

  return io;
};
