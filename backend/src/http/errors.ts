export const ERROR_CODES = {
  unauthorized: "UNAUTHORIZED",
  invalidRequest: "INVALID_REQUEST",
  meetingNotFound: "MEETING_NOT_FOUND",
  notFound: "NOT_FOUND",
  internalError: "INTERNAL_ERROR",
} as const;

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export const isApiError = (error: unknown): error is ApiError => error instanceof ApiError;
