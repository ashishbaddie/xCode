import type { NextFunction, Request, RequestHandler, Response } from "express";
import type { ApiResponse } from "@meetbrief/shared";
import { ApiError, ERROR_CODES, isApiError } from "./errors.js";

export const sendData = <T>(response: Response, data: T, status = 200): Response =>
  response.status(status).json({ success: true, data } satisfies ApiResponse<T>);

export const sendError = (response: Response, status: number, code: string, message: string): Response =>
  response.status(status).json({ success: false, error: { code, message } } satisfies ApiResponse<never>);

type AsyncHandler = (request: Request, response: Response, next: NextFunction) => Promise<unknown>;

/** Express 4 does not forward rejected promises, so wrap async handlers explicitly. */
export const asyncHandler = (handler: AsyncHandler): RequestHandler => (request, response, next) => {
  handler(request, response, next).catch(next);
};

export const notFoundHandler: RequestHandler = (_request, _response, next) => {
  next(new ApiError(404, ERROR_CODES.notFound, "Route not found."));
};

export const errorHandler = (
  error: unknown,
  _request: Request,
  response: Response,
  next: NextFunction,
): void => {
  if (response.headersSent) {
    next(error);
    return;
  }

  if (isApiError(error)) {
    sendError(response, error.status, error.code, error.message);
    return;
  }

  // Body parser errors (malformed JSON, oversized payload).
  if (typeof error === "object" && error !== null && "type" in error) {
    const type = (error as { type?: unknown }).type;
    if (type === "entity.parse.failed") {
      sendError(response, 400, ERROR_CODES.invalidRequest, "Invalid JSON body.");
      return;
    }
    if (type === "entity.too.large") {
      sendError(response, 413, ERROR_CODES.invalidRequest, "Request body is too large.");
      return;
    }
  }

  console.error("[backend] unhandled error", error);
  sendError(response, 500, ERROR_CODES.internalError, "Internal server error.");
};
