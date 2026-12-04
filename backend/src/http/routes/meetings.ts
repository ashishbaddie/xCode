import { Router } from "express";
import type { PrismaClient } from "@prisma/client";
import type { AudioSource, CreateMeetingRequest } from "@meetbrief/shared";
import { asyncHandler, sendData } from "../respond.js";
import { ApiError, ERROR_CODES } from "../errors.js";
import { workspaceIdOf } from "../middleware/workspace.js";
import type { AppConfig } from "../../config.js";
import {
  createMeeting,
  deleteMeetingForWorkspace,
  ensureShareTokenForMeeting,
  findMeetingForWorkspace,
  listMeetingsForWorkspace,
  toTranscriptDto,
} from "../../services/meetings.js";
import { generateCatchUpSummary } from "../../services/summarization.js";

const TITLE_MAX_LENGTH = 200;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CATCH_UP_WINDOW_MS = 3 * 60 * 1000;
const inFlightCatchUps = new Set<string>();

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

export const createMeetingsRouter = (prisma: PrismaClient, config: AppConfig): Router => {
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

  router.post(
    "/:meetingId/share",
    asyncHandler(async (request, response) => {
      const { meetingId } = request.params;
      if (!UUID_PATTERN.test(meetingId)) {
        throw new ApiError(404, ERROR_CODES.meetingNotFound, "Meeting not found.");
      }

      const share = await ensureShareTokenForMeeting(
        prisma,
        workspaceIdOf(response),
        meetingId,
        config.publicAppUrl,
      );
      sendData(response, share);
    }),
  );

  router.delete(
    "/:meetingId",
    asyncHandler(async (request, response) => {
      const { meetingId } = request.params;
      if (!UUID_PATTERN.test(meetingId)) {
        throw new ApiError(404, ERROR_CODES.meetingNotFound, "Meeting not found.");
      }

      const result = await deleteMeetingForWorkspace(prisma, workspaceIdOf(response), meetingId);
      sendData(response, result);
    }),
  );

  router.post(
    "/:meetingId/catch-up",
    asyncHandler(async (request, response) => {
      const { meetingId } = request.params;
      if (!UUID_PATTERN.test(meetingId)) {
        throw new ApiError(404, ERROR_CODES.meetingNotFound, "Meeting not found.");
      }

      const workspaceId = workspaceIdOf(response);
      const meeting = await prisma.meeting.findFirst({
        where: { id: meetingId, workspaceId },
        select: { id: true, title: true, status: true },
      });

      if (!meeting) {
        throw new ApiError(404, ERROR_CODES.meetingNotFound, "Meeting not found.");
      }

      if (meeting.status !== "recording") {
        throw new ApiError(
          409,
          ERROR_CODES.invalidState,
          "Catch-up is only available while the meeting is recording.",
        );
      }

      if (inFlightCatchUps.has(meetingId)) {
        throw new ApiError(
          409,
          ERROR_CODES.invalidState,
          "A catch-up summary is already being generated for this meeting.",
        );
      }

      inFlightCatchUps.add(meetingId);
      try {
        const rows = await prisma.transcriptSegment.findMany({
          where: { meetingId, isFinal: true },
          orderBy: [{ startTime: "asc" }, { id: "asc" }],
        });

        if (rows.length === 0) {
          throw new ApiError(
            409,
            ERROR_CODES.emptyTranscript,
            "Not enough finalized transcript yet to generate a catch-up.",
          );
        }

        const segments = rows.map(toTranscriptDto);
        const toMs = segments.reduce((max, seg) => Math.max(max, seg.endTime), 0);
        const windowStartMs = Math.max(0, toMs - CATCH_UP_WINDOW_MS);
        const windowSegments = segments.filter((seg) => seg.endTime >= windowStartMs);
        const totalChars = windowSegments.reduce((sum, seg) => sum + seg.text.trim().length, 0);

        if (windowSegments.length === 0 || totalChars < 15) {
          throw new ApiError(
            409,
            ERROR_CODES.emptyTranscript,
            "Not enough finalized transcript yet to generate a catch-up.",
          );
        }

        const fromMs = Math.max(windowStartMs, windowSegments[0].startTime);
        const catchUp = await generateCatchUpSummary(
          config.geminiApiKey,
          config.geminiModel,
          {
            title: meeting.title,
            transcript: windowSegments,
            fromMs,
            toMs,
          },
        );

        sendData(response, catchUp);
      } finally {
        inFlightCatchUps.delete(meetingId);
      }
    }),
  );

  return router;
};
