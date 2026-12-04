import type {
  ApiResponse,
  CreateMeetingRequest,
  Meeting,
  PublicNotes,
  ShareResponse,
} from "@meetbrief/shared";

export interface CatchUpResponse {
  discussed: string;
  decisions: string;
  openItems: string;
  fromMs: number;
  toMs: number;
}

export class ApiClientError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = "ApiClientError";
    this.code = code;
    this.status = status;
  }
}

const request = async <T>(path: string, init: RequestInit = {}): Promise<T> => {
  const headers = new Headers(init.headers);
  if (init.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;
  try {
    response = await fetch(path, {
      credentials: "same-origin",
      cache: "no-store",
      ...init,
      headers,
    });
  } catch {
    throw new ApiClientError(
      "NETWORK_ERROR",
      "Unable to reach the MeetBrief server. Check your connection and try again.",
      0,
    );
  }

  let body: ApiResponse<T>;
  try {
    body = (await response.json()) as ApiResponse<T>;
  } catch {
    throw new ApiClientError(
      "INVALID_RESPONSE",
      "The server returned an unreadable response.",
      response.status,
    );
  }

  if (!body.success) {
    throw new ApiClientError(body.error.code, body.error.message, response.status);
  }

  if (!response.ok) {
    throw new ApiClientError("REQUEST_FAILED", "The request could not be completed.", response.status);
  }

  return body.data;
};

export const getErrorMessage = (error: unknown): string => {
  if (error instanceof ApiClientError) {
    return error.message;
  }
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }
  return "Something went wrong. Please try again.";
};

const meetingPath = (meetingId: string): string =>
  `/api/meetings/${encodeURIComponent(meetingId)}`;

export const api = {
  health: (): Promise<{ status: "ok" }> => request("/api/health"),

  ensureSession: (): Promise<{ ready: true }> =>
    request("/api/session", {
      method: "POST",
    }),

  listMeetings: (): Promise<Meeting[]> => request("/api/meetings"),

  createMeeting: (payload: CreateMeetingRequest): Promise<Meeting> =>
    request("/api/meetings", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getMeeting: (meetingId: string): Promise<Meeting> => request(meetingPath(meetingId)),

  shareMeeting: (meetingId: string): Promise<ShareResponse> =>
    request(`${meetingPath(meetingId)}/share`, {
      method: "POST",
    }),

  getPublicNotes: (token: string): Promise<PublicNotes> =>
    request(`/api/share/${encodeURIComponent(token)}`),

  deleteMeeting: (meetingId: string): Promise<{ deleted: true }> =>
    request(meetingPath(meetingId), {
      method: "DELETE",
    }),

  catchUp: (meetingId: string): Promise<CatchUpResponse> =>
    request(`${meetingPath(meetingId)}/catch-up`, {
      method: "POST",
    }),
};
