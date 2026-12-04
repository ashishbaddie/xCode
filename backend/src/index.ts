import "dotenv/config";
import { createServer } from "node:http";
import { PrismaClient } from "@prisma/client";
import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { createSocketServer } from "./socket.js";

const config = loadConfig();
const prisma = new PrismaClient();

try {
  await prisma.$connect();
} catch (error) {
  console.error("[backend] database connection failed", error);
  process.exit(1);
}

const app = createApp(prisma, config);
const httpServer = createServer(app);
const io = createSocketServer(httpServer, prisma, {
  assemblyAiApiKey: config.assemblyAiApiKey,
  // Stage A3: pass `summarizeTranscript` here. The socket layer persists the
  // finalized transcript first, then saves notes, emits summary:ready and
  // transitions the meeting to completed.
});

httpServer.listen(config.port, () => {
  console.log(`[backend] listening on http://localhost:${config.port}`);
});

let shuttingDown = false;

const shutdown = (signal: NodeJS.Signals): void => {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  console.log(`[backend] received ${signal}, shutting down`);

  io.close((error) => {
    if (error) {
      console.error("[backend] shutdown failed", error);
      process.exitCode = 1;
    }
    prisma
      .$disconnect()
      .catch((disconnectError: unknown) => {
        console.error("[backend] database disconnect failed", disconnectError);
        process.exitCode = 1;
      })
      .finally(() => process.exit());
  });
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
