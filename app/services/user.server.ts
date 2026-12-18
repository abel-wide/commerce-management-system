import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb, type AppDatabase } from "~/db/index.server";
import {
  permissions,
  rolePermissions,
  roles,
  sales,
  userRoles,
  users,
} from "~/db/schema";
import { toMoneyNumber } from "~/lib/utils";
import type {
  CreateUserInput,
  UpdateRolePermissionsInput,
  UpdateUserInput,
} from "~/schemas/user.schema";
import {
  PERMISSION_CODES,
  type CustomerSummaryDTO,
  type PermissionCode,
  type PermissionDTO,
  type RoleSummaryDTO,
  type UserDTO,
} from "~/types/commerce";
import { hashPassword } from "./auth.server";
import { AppError, ConflictError, NotFoundError } from "./errors.server";

const VALID_PERM_SET = new Set<string>(PERMISSION_CODES);

/**
 * Lists all roles along with their assigned permission codes.
 */
export async function listRoles(
  database?: AppDatabase
): Promise<RoleSummaryDTO[]> {
  const db = database ?? getDb();
  const roleRows = await db.select().from(roles).orderBy(asc(roles.name));
  const linkRows = await db
    .select({
      roleId: rolePermissions.roleId,
      code: permissions.code,
    })
    .from(rolePermissions)
    .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id));

  const permsByRole = new Map<number, PermissionCode[]>();
  for (const link of linkRows) {
    if (!VALID_PERM_SET.has(link.code)) {
      continue;
    }
    const existing = permsByRole.get(link.roleId) ?? [];
    existing.push(link.code as PermissionCode);
    permsByRole.set(link.roleId, existing);
  }

  return roleRows.map((role) => ({
    id: role.id,
    name: role.name,
    description: role.description ?? null,
    permissions: permsByRole.get(role.id) ?? [],
  }));
}

/**
 * Lists all permissions grouped/ordered by module.
 */
export async function listPermissions(
  database?: AppDatabase
): Promise<PermissionDTO[]> {
  const db = database ?? getDb();
  const rows = await db
    .select()
    .from(permissions)
    .orderBy(asc(permissions.module), asc(permissions.code));

  return rows
    .filter((row) => VALID_PERM_SET.has(row.code))
    .map((row) => ({
      id: row.id,
      code: row.code as PermissionCode,
      module: row.module,
      description: row.description ?? null,
    }));
}

/**
 * Lists all users with their assigned roles.
 */
export async function listUsers(database?: AppDatabase): Promise<UserDTO[]> {
  const db = database ?? getDb();
  const userRows = await db
    .select()
    .from(users)
    .orderBy(desc(users.createdAt));

  const allRoles = await listRoles(db);
  const roleById = new Map(allRoles.map((r) => [r.id, r]));

  const links = await db.select().from(userRoles);
  const rolesByUser = new Map<number, RoleSummaryDTO[]>();
  for (const link of links) {
    const role = roleById.get(link.roleId);
    if (!role) {
      continue;
    }
    const existing = rolesByUser.get(link.userId) ?? [];
    existing.push(role);
    rolesByUser.set(link.userId, existing);
  }

  return userRows.map((user) => ({
    id: user.id,
    name: user.name,
    email: user.email,
    isActive: user.isActive,
    roles: rolesByUser.get(user.id) ?? [],
    createdAt: user.createdAt.toISOString(),
  }));
}

/**
 * Lists registered storefront customers along with order count and total spend.
 */
export async function listCustomers(
  database?: AppDatabase
): Promise<CustomerSummaryDTO[]> {
  const db = database ?? getDb();
  const customerRole = await db.query.roles.findFirst({
    where: eq(roles.name, "CUSTOMER"),
  });
  if (!customerRole) {
    return [];
  }

  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      isActive: users.isActive,
      createdAt: users.createdAt,
      ordersCount: sql<number>`COUNT(${sales.id})`,
      totalSpent: sql<number>`COALESCE(SUM(${sales.totalAmount}), 0)`,
      lastOrderAt: sql<Date | null>`MAX(${sales.createdAt})`,
    })
    .from(users)
    .innerJoin(userRoles, eq(users.id, userRoles.userId))
    .leftJoin(sales, eq(users.id, sales.customerId))
    .where(eq(userRoles.roleId, customerRole.id))
    .groupBy(users.id)
    .orderBy(desc(users.createdAt));

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    isActive: row.isActive,
    ordersCount: Number(row.ordersCount ?? 0),
    totalSpent: toMoneyNumber(row.totalSpent),
    lastOrderAt: row.lastOrderAt ? new Date(row.lastOrderAt).toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  }));
}

/**
 * Creates a new user account with a bcrypt-hashed password and assigned roles.
 */
export async function createUser(
  input: CreateUserInput,
  database?: AppDatabase
): Promise<UserDTO> {
  const db = database ?? getDb();
  const email = input.email.trim().toLowerCase();

  const existing = await db.query.users.findFirst({
    where: eq(users.email, email),
  });
  if (existing) {
    throw new ConflictError(`A user with email "${email}" already exists.`);
  }

  const passwordHash = await hashPassword(input.password);

  const createdId = await db.transaction(async (tx) => {
    const [result] = await tx.insert(users).values({
      name: input.name.trim(),
      email,
      passwordHash,
      isActive: input.isActive,
    });

    const userId = Number(result.insertId);
    for (const roleId of Array.from(new Set(input.roleIds))) {
      await tx.insert(userRoles).values({ userId, roleId });
    }
    return userId;
  });

  const allUsers = await listUsers(db);
  const created = allUsers.find((u) => u.id === createdId);
  if (!created) {
    throw new Error("Failed to load created user.");
  }
  return created;
}

/**
 * Updates an existing user's profile, active state, optional password, and assigned roles.
 */
export async function updateUser(
  input: UpdateUserInput,
  actorUserId: number,
  database?: AppDatabase
): Promise<UserDTO> {
  const db = database ?? getDb();
  const existing = await db.query.users.findFirst({
    where: eq(users.id, input.userId),
  });
  if (!existing) {
    throw new NotFoundError(`User #${input.userId} was not found.`);
  }

  if (existing.id === actorUserId && !input.isActive) {
    throw new AppError("You cannot deactivate your own account.", 400);
  }

  const normalizedEmail = input.email.trim().toLowerCase();
  const emailOwner = await db.query.users.findFirst({
    where: and(
      eq(users.email, normalizedEmail),
      sql`${users.id} != ${input.userId}`
    ),
  });
  if (emailOwner) {
    throw new ConflictError(`Email "${normalizedEmail}" is already in use.`);
  }

  const nextHash =
    input.password && input.password.trim().length > 0
      ? await hashPassword(input.password)
      : existing.passwordHash;

  await db.transaction(async (tx) => {
    await tx
      .update(users)
      .set({
        name: input.name.trim(),
        email: normalizedEmail,
        passwordHash: nextHash,
        isActive: input.isActive,
      })
      .where(eq(users.id, input.userId));

    await tx.delete(userRoles).where(eq(userRoles.userId, input.userId));
    for (const roleId of Array.from(new Set(input.roleIds))) {
      await tx.insert(userRoles).values({ userId: input.userId, roleId });
    }
  });

  const allUsers = await listUsers(db);
  const updated = allUsers.find((u) => u.id === input.userId);
  if (!updated) {
    throw new Error("Failed to load updated user.");
  }
  return updated;
}

/**
 * Deletes a user account (prevents self-deletion).
 */
export async function deleteUser(
  userId: number,
  actorUserId: number,
  database?: AppDatabase
): Promise<void> {
  if (userId === actorUserId) {
    throw new AppError("You cannot delete your own active account.", 400);
  }
  const db = database ?? getDb();
  const existing = await db.query.users.findFirst({
    where: eq(users.id, userId),
  });
  if (!existing) {
    throw new NotFoundError(`User #${userId} was not found.`);
  }
  await db.delete(users).where(eq(users.id, userId));
}

/**
 * Replaces the permission set assigned to a given role inside a transaction.
 */
export async function updateRolePermissions(
  input: UpdateRolePermissionsInput,
  database?: AppDatabase
): Promise<void> {
  const db = database ?? getDb();
  const role = await db.query.roles.findFirst({
    where: eq(roles.id, input.roleId),
  });
  if (!role) {
    throw new NotFoundError(`Role #${input.roleId} was not found.`);
  }

  if (role.name === "ADMIN") {
    throw new AppError(
      "The ADMIN role retains full system permissions and cannot be restricted.",
      400
    );
  }

  await db.transaction(async (tx) => {
    await tx
      .delete(rolePermissions)
      .where(eq(rolePermissions.roleId, input.roleId));

    if (input.permissions.length > 0) {
      const permRows = await tx
        .select()
        .from(permissions)
        .where(inArray(permissions.code, input.permissions));

      for (const perm of permRows) {
        await tx.insert(rolePermissions).values({
          roleId: input.roleId,
          permissionId: perm.id,
        });
      }
    }
  });
}
