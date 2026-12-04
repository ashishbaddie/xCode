import { Router } from "express";
import type { PrismaClient } from "@prisma/client";
import type { AppConfig } from "../../config.js";
import { parseCookies } from "../../lib/cookies.js";
import { asyncHandler, sendData } from "../respond.js";
import {
  createWorkspace,
  findWorkspaceByToken,
  SESSION_COOKIE_NAME,
} from "../../services/workspaces.js";

export const createSessionRouter = (prisma: PrismaClient, config: AppConfig): Router => {
  const router = Router();

  router.post(
    "/",
    asyncHandler(async (request, response) => {
      const existingToken = parseCookies(request.headers.cookie)[SESSION_COOKIE_NAME];

      // Reuse a valid session so a refresh does not orphan the workspace.
      if (existingToken) {
        const existing = await findWorkspaceByToken(prisma, existingToken);
        if (existing) {
          sendData(response, { ready: true });
          return;
        }
      }

      const { token } = await createWorkspace(prisma);
      response.cookie(SESSION_COOKIE_NAME, token, {
        httpOnly: true,
        sameSite: "lax",
        secure: config.isProduction,
        path: "/",
        maxAge: config.sessionTtlMs,
      });
      sendData(response, { ready: true });
    }),
  );

  return router;
};
