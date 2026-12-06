import { hasAnyPermission, hasPermission } from "~/lib/permissions";
import type { AuthenticatedUser, PermissionCode } from "~/types/commerce";
import { AuthorizationError } from "./errors.server";

export { hasAnyPermission, hasPermission };

/**
 * Server-side permission enforcement guard. Throws AuthorizationError (403) if missing.
 */
export function assertPermission(
  user: Pick<AuthenticatedUser, "permissions" | "roles">,
  permission: PermissionCode,
  customMessage?: string
): void {
  if (!hasPermission(user, permission)) {
    throw new AuthorizationError(
      customMessage ?? `Missing required permission: ${permission}`
    );
  }
}

/**
 * Loader/Action guard that throws a 403 HTTP Response if the user lacks permission.
 */
export function requirePermission(
  user: AuthenticatedUser,
  permission: PermissionCode
): void {
  if (!hasPermission(user, permission)) {
    throw new Response(
      JSON.stringify({
        error: `Forbidden: requires permission '${permission}'`,
      }),
      {
        status: 403,
        headers: { "Content-Type": "application/json" },
      }
    );
  }
}
