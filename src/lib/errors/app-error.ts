export type AppErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "VALIDATION_ERROR"
  | "CONFLICT"
  | "NOT_FOUND"
  | "RATE_LIMITED"
  | "CONFIGURATION_ERROR"
  | "INTERNAL_ERROR";

export class AppError extends Error {
  public readonly code: AppErrorCode;
  public readonly statusCode: number;
  public readonly fieldErrors?: Record<string, string[]> | undefined;

  constructor(
    message: string,
    code: AppErrorCode = "INTERNAL_ERROR",
    statusCode = 500,
    fieldErrors?: Record<string, string[]>,
  ) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.statusCode = statusCode;
    this.fieldErrors = fieldErrors;
  }
}

export class AuthenticationError extends AppError {
  constructor(message = "Authentication is required to perform this action.") {
    super(message, "UNAUTHENTICATED", 401);
    this.name = "AuthenticationError";
  }
}

export class AuthorizationError extends AppError {
  constructor(message = "You do not have permission to perform this action.") {
    super(message, "FORBIDDEN", 403);
    this.name = "AuthorizationError";
  }
}

export class ValidationError extends AppError {
  constructor(message: string, fieldErrors?: Record<string, string[]>) {
    super(message, "VALIDATION_ERROR", 400, fieldErrors);
    this.name = "ValidationError";
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super(message, "CONFLICT", 409);
    this.name = "ConflictError";
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Requested resource was not found.") {
    super(message, "NOT_FOUND", 404);
    this.name = "NotFoundError";
  }
}

export class RateLimitError extends AppError {
  public readonly retryAfterSeconds: number;

  constructor(retryAfterSeconds: number, message = "Too many requests. Please try again shortly.") {
    super(message, "RATE_LIMITED", 429);
    this.name = "RateLimitError";
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export class ConfigurationError extends AppError {
  constructor(message: string) {
    super(message, "CONFIGURATION_ERROR", 503);
    this.name = "ConfigurationError";
  }
}

export interface PublicErrorPayload {
  code: AppErrorCode;
  message: string;
  statusCode: number;
  fieldErrors?: Record<string, string[]> | undefined;
}

export function toPublicError(error: unknown): PublicErrorPayload {
  if (error instanceof AppError) {
    return {
      code: error.code,
      message: error.message,
      statusCode: error.statusCode,
      ...(error.fieldErrors ? { fieldErrors: error.fieldErrors } : {}),
    };
  }

  // Translate common Postgres / Supabase constraint messages without leaking SQL internals
  if (error && typeof error === "object" && "message" in error) {
    const rawMessage = String((error as { message: unknown }).message ?? "");
    const rawCode = "code" in error ? String((error as { code: unknown }).code ?? "") : "";

    if (rawCode === "23505" || /duplicate key value/i.test(rawMessage)) {
      if (/slug/i.test(rawMessage)) {
        return {
          code: "CONFLICT",
          message: "A restaurant with this slug already exists. Choose a unique slug.",
          statusCode: 409,
        };
      }
      if (/restaurant_invitations_pending_email_idx/i.test(rawMessage)) {
        return {
          code: "CONFLICT",
          message: "A pending invitation already exists for this email and role.",
          statusCode: 409,
        };
      }
      if (/restaurant_tables_branch_number_uniq/i.test(rawMessage)) {
        return {
          code: "CONFLICT",
          message: "A table with this number already exists in the selected branch.",
          statusCode: 409,
        };
      }
      if (/qr_tokens_one_active_per_table_uniq/i.test(rawMessage)) {
        return {
          code: "CONFLICT",
          message: "An active QR code already exists for this table.",
          statusCode: 409,
        };
      }
      if (/menu_categories_restaurant_name_active_uniq/i.test(rawMessage)) {
        return {
          code: "CONFLICT",
          message: "A menu category with this name already exists.",
          statusCode: 409,
        };
      }
      if (/item_variants_item_name_active_uniq/i.test(rawMessage)) {
        return {
          code: "CONFLICT",
          message: "An active variant with this name already exists for this menu item.",
          statusCode: 409,
        };
      }
      if (/modifier_options_group_name_active_uniq/i.test(rawMessage)) {
        return {
          code: "CONFLICT",
          message: "An active option with this name already exists in this modifier group.",
          statusCode: 409,
        };
      }
      return {
        code: "CONFLICT",
        message: "A record with these unique details already exists.",
        statusCode: 409,
      };
    }

    if (
      rawCode === "42501" ||
      /Platform admin required|Active restaurant owner required|Not authorized|Sign in with the invited email/i.test(
        rawMessage,
      )
    ) {
      return {
        code: "FORBIDDEN",
        message: rawMessage || "You are not authorized to perform this action.",
        statusCode: 403,
      };
    }

    if (
      /Invalid timezone|Invitation has expired|Invitation is invalid|Restaurant is not active|User is already a member|No matching admin setup|Email must be verified/i.test(
        rawMessage,
      )
    ) {
      return {
        code: "VALIDATION_ERROR",
        message: rawMessage,
        statusCode: 400,
      };
    }
  }

  return {
    code: "INTERNAL_ERROR",
    message: "An unexpected server error occurred. Please try again.",
    statusCode: 500,
  };
}
