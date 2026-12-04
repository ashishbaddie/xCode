import { Router } from "express";
import type { PrismaClient } from "@prisma/client";
import { asyncHandler, sendData } from "../respond.js";
import { ApiError, ERROR_CODES } from "../errors.js";
import { findPublicNotesByShareToken } from "../../services/meetings.js";

export const createShareRouter = (prisma: PrismaClient): Router => {
  const router = Router();

  router.use((_request, response, next) => {
    response.set("Cache-Control", "no-store");
    next();
  });

  router.get(
    "/:token",
    asyncHandler(async (request, response) => {
      const { token } = request.params;
      const publicNotes = await findPublicNotesByShareToken(prisma, token);
      if (!publicNotes) {
        throw new ApiError(
          404,
          ERROR_CODES.invalidShareToken,
          "This share link is invalid or unavailable.",
        );
      }
      sendData(response, publicNotes);
    }),
  );

  return router;
};
