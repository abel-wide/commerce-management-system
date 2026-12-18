import type { AuthenticatedUser, PermissionCode } from "~/types/commerce";

/**
 * Checks whether an authenticated user possesses a specific permission.
 * Safe for both client UI visibility gating and server-side RBAC enforcement.
 */
export function hasPermission(
  user: Pick<AuthenticatedUser, "permissions" | "roles">,
  permission: PermissionCode
): boolean {
  if (user.roles.includes("ADMIN")) {
    return true;
  }
  return user.permissions.includes(permission);
}

/**
 * Checks whether an authenticated user possesses at least one of the given permissions.
 */
export function hasAnyPermission(
  user: Pick<AuthenticatedUser, "permissions" | "roles">,
  required: PermissionCode[]
): boolean {
  return required.some((perm) => hasPermission(user, perm));
}

/**
 * Returns true if the user holds an administrative or operational staff role
 * (i.e. any role with dashboard/admin portal access).
 */
export function isStaffUser(
  user: Pick<AuthenticatedUser, "permissions" | "roles">
): boolean {
  return hasPermission(user, "dashboard:view");
}
