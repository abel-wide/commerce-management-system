import bcrypt from "bcrypt";
import { eq } from "drizzle-orm";
import { redirect } from "react-router";
import { getDb, type AppDatabase } from "~/db/index.server";
import { permissions, rolePermissions, roles, userRoles, users } from "~/db/schema";
import { isStaffUser } from "~/lib/permissions";
import type { RegisterCustomerInput } from "~/schemas/auth.schema";
import { PERMISSION_CODES, type AuthenticatedUser, type PermissionCode } from "~/types/commerce";
import { AuthenticationError, ConflictError } from "./errors.server";
import { getSessionUserId } from "./session.server";

const BCRYPT_ROUNDS = 12;
const VALID_PERMISSION_SET = new Set<string>(PERMISSION_CODES);

/**
 * Hashes a plain-text password securely using bcrypt.
 */
export async function hashPassword(plainPassword: string): Promise<string> {
  return bcrypt.hash(plainPassword, BCRYPT_ROUNDS);
}

/**
 * Verifies a plain-text password against a stored bcrypt hash.
 */
export async function verifyPassword(
  plainPassword: string,
  passwordHash: string
): Promise<boolean> {
  return bcrypt.compare(plainPassword, passwordHash);
}

/**
 * Loads a user along with all assigned roles and resolved permission codes.
 */
export async function loadAuthenticatedUser(
  userId: number,
  database?: AppDatabase
): Promise<AuthenticatedUser | null> {
  const db = database ?? getDb();
  const userRow = await db.query.users.findFirst({
    where: eq(users.id, userId),
  });

  if (!userRow || !userRow.isActive) {
    return null;
  }

  const assignedRoles = await db
    .select({
      roleId: roles.id,
      roleName: roles.name,
    })
    .from(userRoles)
    .innerJoin(roles, eq(userRoles.roleId, roles.id))
    .where(eq(userRoles.userId, userRow.id));

  const roleNames = assignedRoles.map((r) => r.roleName);
  const permissionSet = new Set<PermissionCode>();

  for (const roleRow of assignedRoles) {
    const permRows = await db
      .select({ code: permissions.code })
      .from(rolePermissions)
      .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
      .where(eq(rolePermissions.roleId, roleRow.roleId));

    for (const permRow of permRows) {
      if (VALID_PERMISSION_SET.has(permRow.code)) {
        permissionSet.add(permRow.code as PermissionCode);
      }
    }
  }

  return {
    id: userRow.id,
    name: userRow.name,
    email: userRow.email,
    isActive: userRow.isActive,
    roles: roleNames,
    permissions: Array.from(permissionSet),
  };
}

/**
 * Validates user credentials against MySQL and returns the authenticated user context.
 */
export async function authenticateCredentials(
  email: string,
  password: string,
  database?: AppDatabase
): Promise<AuthenticatedUser> {
  const db = database ?? getDb();
  const normalizedEmail = email.trim().toLowerCase();

  const userRow = await db.query.users.findFirst({
    where: eq(users.email, normalizedEmail),
  });

  if (!userRow) {
    throw new AuthenticationError("Invalid email or password.");
  }

  if (!userRow.isActive) {
    throw new AuthenticationError(
      "This account has been deactivated. Contact an administrator."
    );
  }

  const passwordValid = await verifyPassword(password, userRow.passwordHash);
  if (!passwordValid) {
    throw new AuthenticationError("Invalid email or password.");
  }

  const authUser = await loadAuthenticatedUser(userRow.id, db);
  if (!authUser) {
    throw new AuthenticationError("Unable to load user permissions.");
  }

  return authUser;
}

/**
 * Registers a new storefront customer account with bcrypt hashing and CUSTOMER role.
 */
export async function registerCustomerAccount(
  input: Pick<RegisterCustomerInput, "name" | "email" | "password">,
  database?: AppDatabase
): Promise<AuthenticatedUser> {
  const db = database ?? getDb();
  const normalizedEmail = input.email.trim().toLowerCase();

  const existing = await db.query.users.findFirst({
    where: eq(users.email, normalizedEmail),
  });
  if (existing) {
    throw new ConflictError(`An account with "${normalizedEmail}" already exists.`);
  }

  let customerRole = await db.query.roles.findFirst({
    where: eq(roles.name, "CUSTOMER"),
  });
  if (!customerRole) {
    await db.insert(roles).values({
      name: "CUSTOMER",
      description: "Storefront shopper account",
    });
    customerRole = await db.query.roles.findFirst({
      where: eq(roles.name, "CUSTOMER"),
    });
  }

  const passwordHash = await hashPassword(input.password);
  const createdId = await db.transaction(async (tx) => {
    const [result] = await tx.insert(users).values({
      name: input.name.trim(),
      email: normalizedEmail,
      passwordHash,
      isActive: true,
    });
    const userId = Number(result.insertId);
    if (customerRole) {
      await tx.insert(userRoles).values({
        userId,
        roleId: customerRole.id,
      });
    }
    return userId;
  });

  const authUser = await loadAuthenticatedUser(createdId, db);
  if (!authUser) {
    throw new AuthenticationError("Failed to initialize customer session.");
  }
  return authUser;
}

/**
 * Returns the authenticated user for the current request, or null if unauthenticated.
 */
export async function getOptionalUser(
  request: Request
): Promise<AuthenticatedUser | null> {
  const userId = await getSessionUserId(request);
  if (!userId) {
    return null;
  }
  return loadAuthenticatedUser(userId);
}

/**
 * Ensures the request has a valid authenticated session; redirects to /login otherwise.
 */
export async function requireAuthenticatedUser(
  request: Request
): Promise<AuthenticatedUser> {
  const user = await getOptionalUser(request);
  if (!user) {
    const url = new URL(request.url);
    const redirectTo = encodeURIComponent(url.pathname + url.search);
    throw redirect(`/login?redirectTo=${redirectTo}`);
  }
  return user;
}

/**
 * Ensures the request belongs to an authenticated staff/admin user;
 * redirects storefront customers back to / instead of exposing admin routes.
 */
export async function requireStaffUser(
  request: Request
): Promise<AuthenticatedUser> {
  const user = await requireAuthenticatedUser(request);
  if (!isStaffUser(user)) {
    throw redirect("/");
  }
  return user;
}
