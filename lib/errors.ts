export type AppErrorCode =
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "VALIDATION_ERROR"
  | "RATE_LIMITED"
  | "QUOTA_EXCEEDED"
  | "CONFLICT"
  | "SCOPE_LOCKED"
  | "INGESTION_FAILED"
  | "PROVIDER_ERROR"
  | "INTERNAL_ERROR";

export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly status: number;

  constructor(code: AppErrorCode, message: string, status: number) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = status;
  }
}

export function unauthorized(message = "Authentication required.") {
  return new AppError("UNAUTHORIZED", message, 401);
}

export function forbidden(message = "You do not have permission to perform this action.") {
  return new AppError("FORBIDDEN", message, 403);
}

export function notFound(message = "Resource not found.") {
  return new AppError("NOT_FOUND", message, 404);
}

export function validationError(message: string) {
  return new AppError("VALIDATION_ERROR", message, 400);
}

export function conflict(message: string) {
  return new AppError("CONFLICT", message, 409);
}

export function scopeLocked(
  message = "Document scope is locked for this conversation.",
) {
  return new AppError("SCOPE_LOCKED", message, 409);
}

export function quotaExceeded(message: string) {
  return new AppError("QUOTA_EXCEEDED", message, 409);
}

export function rateLimited(message = "Too many requests. Try again shortly.") {
  return new AppError("RATE_LIMITED", message, 429);
}

export function providerError(message: string, status = 502) {
  return new AppError("PROVIDER_ERROR", message, status);
}
