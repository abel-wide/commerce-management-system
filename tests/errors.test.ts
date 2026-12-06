import { describe, expect, it } from "vitest";
import {
  AppError,
  AuthenticationError,
  ConflictError,
  toSafeErrorMessage,
} from "~/services/errors.server";

describe("Server Error Mapping", () => {
  it("preserves AppError messages cleanly", () => {
    expect(toSafeErrorMessage(new AppError("Bad payload", 400))).toBe(
      "Bad payload"
    );
    expect(toSafeErrorMessage(new AuthenticationError())).toBe(
      "Invalid email or password"
    );
    expect(toSafeErrorMessage(new ConflictError("Duplicate SKU"))).toBe(
      "Duplicate SKU"
    );
  });

  it("maps MySQL driver error codes to readable user messages", () => {
    expect(toSafeErrorMessage({ code: "ER_DUP_ENTRY" })).toContain(
      "already exists"
    );
    expect(toSafeErrorMessage({ code: "ER_ROW_IS_REFERENCED_2" })).toContain(
      "referenced by existing transactions"
    );
    expect(toSafeErrorMessage({ code: "ECONNREFUSED" })).toContain(
      "Database connection is unavailable"
    );
  });

  it("handles unknown values safely", () => {
    expect(toSafeErrorMessage(null)).toBe("An unexpected server error occurred.");
  });
});
