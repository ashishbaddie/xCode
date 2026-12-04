import { Router } from "express";
import type { PrismaClient } from "@prisma/client";
import type { AudioSource, CreateMeetingRequest } from "@meetbrief/shared";
import { asyncHandler, sendData } from "../respond.js";
import { ApiError, ERROR_CODES } from "../errors.js";
import { workspaceIdOf } from "../middleware/workspace.js";
import {
  createMeeting,
  findMeetingForWorkspace,
  listMeetingsForWorkspace,
} from "../../services/meetings.js";

const TITLE_MAX_LENGTH = 200;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const invalidRequest = (message: string): ApiError =>
  new ApiError(400, ERROR_CODES.invalidRequest, message);

const parseCreateMeetingRequest = (body: unknown): { title: string; source: AudioSource } => {
  if (typeof body !== "object" || body === null) {
    throw invalidRequest("A JSON request body is required.");
  }

  const candidate = body as Partial<CreateMeetingRequest>;

  if (typeof candidate.title !== "string") {
    throw invalidRequest("A meeting title is required.");
  }
  const title = candidate.title.trim();
  if (title.length === 0) {
    throw invalidRequest("A meeting title is required.");
  }
  if (title.length > TITLE_MAX_LENGTH) {
    throw invalidRequest(`Meeting title must be at most ${TITLE_MAX_LENGTH} characters.`);
  }

  if (candidate.source !== "mic" && candidate.source !== "tab") {
    throw invalidRequest('Meeting source must be "mic" or "tab".');
  }

  if (candidate.consentAccepted !== true) {
    throw invalidRequest("Recording consent must be accepted.");
  }

  return { title, source: candidate.source };
};

export const createMeetingsRouter = (prisma: PrismaClient): Router => {
  const router = Router();

  // Private meeting data must never be cached by browsers or proxies.
  router.use((_request, response, next) => {
    response.set("Cache-Control", "no-store");
    next();
  });

  router.post(
    "/",
    asyncHandler(async (request, response) => {
      const input = parseCreateMeetingRequest(request.body);
      const meeting = await createMeeting(prisma, workspaceIdOf(response), input);
      sendData(response, meeting, 201);
    }),
  );

  router.get(
    "/",
    asyncHandler(async (_request, response) => {
      const meetings = await listMeetingsForWorkspace(prisma, workspaceIdOf(response));
      sendData(response, meetings);
    }),
  );

  router.get(
    "/:meetingId",
    asyncHandler(async (request, response) => {
      const { meetingId } = request.params;
      if (!UUID_PATTERN.test(meetingId)) {
        throw new ApiError(404, ERROR_CODES.meetingNotFound, "Meeting not found.");
      }

      const meeting = await findMeetingForWorkspace(prisma, workspaceIdOf(response), meetingId);
      if (!meeting) {
        throw new ApiError(404, ERROR_CODES.meetingNotFound, "Meeting not found.");
      }

      sendData(response, meeting);
    }),
  );

  return router;
};
