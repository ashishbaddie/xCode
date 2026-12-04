import type { PrismaClient } from "@prisma/client";
import type { RequestHandler } from "express";
import { parseCookies } from "../../lib/cookies.js";
import { asyncHandler } from "../respond.js";
import { ApiError, ERROR_CODES } from "../errors.js";
import { findWorkspaceByToken, SESSION_COOKIE_NAME } from "../../services/workspaces.js";

/**
 * Resolves the server-issued workspace cookie and rejects the request when it
 * is missing, unknown or expired. Every private route must sit behind this.
 */
export const createRequireWorkspace = (prisma: PrismaClient): RequestHandler =>
  asyncHandler(async (request, response, next) => {
    const token = parseCookies(request.headers.cookie)[SESSION_COOKIE_NAME];
    if (!token) {
      throw new ApiError(401, ERROR_CODES.unauthorized, "A workspace session is required.");
    }

    const workspace = await findWorkspaceByToken(prisma, token);
    if (!workspace) {
      throw new ApiError(401, ERROR_CODES.unauthorized, "A workspace session is required.");
    }

    response.locals.workspaceId = workspace.id;
    next();
  });

export const workspaceIdOf = (response: { locals: Record<string, unknown> }): string =>
  response.locals.workspaceId as string;
