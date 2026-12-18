import { describe, expect, it } from "vitest";
import { isStaffUser } from "~/lib/permissions";
import { hashPassword, verifyPassword } from "~/services/auth.server";
import { AuthorizationError } from "~/services/errors.server";
import {
  assertPermission,
  hasAnyPermission,
  hasPermission,
  requirePermission,
} from "~/services/rbac.server";
import {
  createUserSession,
  destroyUserSession,
  getSessionUserId,
} from "~/services/session.server";
import type { AuthenticatedUser } from "~/types/commerce";

const cashierUser: AuthenticatedUser = {
  id: 3,
  name: "Cashier",
  email: "cashier@commerce.local",
  isActive: true,
  roles: ["CASHIER"],
  permissions: ["dashboard:view", "products:read", "sales:read", "sales:create"],
};

const adminUser: AuthenticatedUser = {
  id: 1,
  name: "Admin",
  email: "admin@commerce.local",
  isActive: true,
  roles: ["ADMIN"],
  permissions: [],
};

describe("Authentication & Password Hashing", () => {
  it("hashes password securely with bcrypt and verifies matching password", async () => {
    const plain = "StrongPass@2026";
    const hashed = await hashPassword(plain);

    expect(hashed).not.toBe(plain);
    expect(hashed.startsWith("$2")).toBe(true);
    expect(await verifyPassword(plain, hashed)).toBe(true);
    expect(await verifyPassword("WrongPass@2026", hashed)).toBe(false);
  });
});

describe("Cookie Session Management", () => {
  it("creates an HttpOnly cookie session and reads back the userId", async () => {
    const response = await createUserSession(42, "/");
    expect(response.status).toBe(302);

    const setCookie = response.headers.get("Set-Cookie");
    expect(setCookie).toBeTruthy();
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=Lax");

    const cookiePair = setCookie!.split(";")[0] ?? "";
    const req = new Request("http://localhost:5173/", {
      headers: { Cookie: cookiePair },
    });
    const sessionUserId = await getSessionUserId(req);
    expect(sessionUserId).toBe(42);
  });

  it("rejects tampered session cookies and returns null", async () => {
    const req = new Request("http://localhost:5173/", {
      headers: { Cookie: "__commerce_session=tampered.invalid.value" },
    });
    const sessionUserId = await getSessionUserId(req);
    expect(sessionUserId).toBeNull();
  });

  it("destroys session cookie on logout", async () => {
    const req = new Request("http://localhost:5173/logout", {
      method: "POST",
    });
    const response = await destroyUserSession(req);
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe("/login");
    const setCookie = response.headers.get("Set-Cookie") ?? "";
    expect(setCookie).toContain("__commerce_session=;");
    expect(setCookie).toContain("Expires=Thu, 01 Jan 1970 00:00:00 GMT");
  });
});

describe("RBAC Permission Enforcement", () => {
  it("grants ADMIN full access regardless of explicit permission array", () => {
    expect(hasPermission(adminUser, "roles:manage")).toBe(true);
    expect(hasPermission(adminUser, "sales:discount")).toBe(true);
  });

  it("allows permitted actions and denies unauthorized actions", () => {
    expect(hasPermission(cashierUser, "sales:create")).toBe(true);
    expect(hasPermission(cashierUser, "sales:discount")).toBe(false);
    expect(hasAnyPermission(cashierUser, ["users:manage", "sales:read"])).toBe(
      true
    );

    expect(() => assertPermission(cashierUser, "sales:create")).not.toThrow();
    expect(() => assertPermission(cashierUser, "sales:discount")).toThrow(
      AuthorizationError
    );
  });

  it("throws a 403 Response when requirePermission fails", () => {
    try {
      requirePermission(cashierUser, "users:manage");
      expect.fail("Expected requirePermission to throw a 403 Response");
    } catch (thrown) {
      expect(thrown).toBeInstanceOf(Response);
      expect((thrown as Response).status).toBe(403);
    }
  });

  it("distinguishes staff users from storefront customers", () => {
    const customerUser: AuthenticatedUser = {
      id: 10,
      name: "Shopper",
      email: "shopper@commerce.local",
      isActive: true,
      roles: ["CUSTOMER"],
      permissions: [],
    };
    expect(isStaffUser(customerUser)).toBe(false);
    expect(isStaffUser(cashierUser)).toBe(true);
    expect(isStaffUser(adminUser)).toBe(true);
  });
});
