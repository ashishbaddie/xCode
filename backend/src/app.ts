import express, { type Express } from "express";
import type { PrismaClient } from "@prisma/client";
import type { AppConfig } from "./config.js";
import { errorHandler, notFoundHandler, sendData } from "./http/respond.js";
import { createRequireWorkspace } from "./http/middleware/workspace.js";
import { createMeetingsRouter } from "./http/routes/meetings.js";
import { createSessionRouter } from "./http/routes/session.js";
import { createShareRouter } from "./http/routes/share.js";

export const createApp = (prisma: PrismaClient, config: AppConfig): Express => {
  const app = express();
  app.disable("x-powered-by");
  if (config.isProduction) {
    app.set("trust proxy", 1);
  }

  app.use(express.json({ limit: "32kb" }));

  // Foundation readiness endpoint. Keep the response shape stable.
  app.get("/api/health", (_request, response) => {
    sendData(response, { status: "ok" });
  });

  app.use("/api/session", createSessionRouter(prisma, config));
  app.use("/api/share", createShareRouter(prisma));
  app.use("/api/meetings", createRequireWorkspace(prisma), createMeetingsRouter(prisma, config));

  app.use("/api", notFoundHandler);
  app.use(errorHandler);

  return app;
};
