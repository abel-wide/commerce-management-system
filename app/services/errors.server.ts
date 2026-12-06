/**
 * Structured domain error hierarchy for predictable server-side error handling.
 */
export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(message: string, statusCode = 400, code = "BAD_REQUEST") {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

export class AuthenticationError extends AppError {
  constructor(message = "Invalid email or password") {
    super(message, 401, "UNAUTHORIZED");
    this.name = "AuthenticationError";
  }
}

export class AuthorizationError extends AppError {
  constructor(message = "You do not have permission to perform this action") {
    super(message, 403, "FORBIDDEN");
    this.name = "AuthorizationError";
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Requested resource was not found") {
    super(message, 404, "NOT_FOUND");
    this.name = "NotFoundError";
  }
}

export class ConflictError extends AppError {
  constructor(message = "A conflicting record already exists") {
    super(message, 409, "CONFLICT");
    this.name = "ConflictError";
  }
}

/**
 * Extracts a safe, user-friendly error message from unknown thrown values,
 * including common MySQL error codes without exposing raw SQL internals.
 */
export function toSafeErrorMessage(error: unknown): string {
  if (error instanceof AppError) {
    return error.message;
  }
  if (typeof error === "object" && error !== null && "code" in error) {
    const dbCode = String((error as { code?: unknown }).code ?? "");
    if (dbCode === "ER_DUP_ENTRY") {
      return "A record with this unique identifier already exists.";
    }
    if (dbCode === "ER_ROW_IS_REFERENCED_2") {
      return "Cannot delete this record because it is referenced by existing transactions.";
    }
    if (dbCode === "ECONNREFUSED" || dbCode === "ER_ACCESS_DENIED_ERROR") {
      return "Database connection is unavailable. Check your MySQL configuration in .env.";
    }
  }
  if (error instanceof Error) {
    return error.message;
  }
  return "An unexpected server error occurred.";
}
