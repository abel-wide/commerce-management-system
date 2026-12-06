import * as React from "react";
import { Form, useActionData, useNavigation } from "react-router";
import { Pencil, ShieldCheck, Trash2, UserPlus } from "lucide-react";
import type { Route } from "./+types/users";
import { AppLayout } from "~/components/layout/AppLayout";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "~/components/ui/alert-dialog";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { useToast } from "~/components/ui/toast";
import { formatDateTime } from "~/lib/utils";
import {
  createUserSchema,
  updateRolePermissionsSchema,
  updateUserSchema,
} from "~/schemas/user.schema";
import { requireAuthenticatedUser } from "~/services/auth.server";
import { getBusinessProfile } from "~/services/commerce.server";
import { toSafeErrorMessage } from "~/services/errors.server";
import { hasPermission } from "~/lib/permissions";
import { requirePermission } from "~/services/rbac.server";
import {
  createUser,
  deleteUser,
  listPermissions,
  listRoles,
  listUsers,
  updateRolePermissions,
  updateUser,
} from "~/services/user.server";
import type { UserDTO } from "~/types/commerce";

export async function loader({ request }: Route.LoaderArgs) {
  const user = await requireAuthenticatedUser(request);
  requirePermission(user, "users:read");
  const business = getBusinessProfile();

  const [users, roles, permissions] = await Promise.all([
    listUsers(),
    listRoles(),
    listPermissions(),
  ]);

  return {
    user,
    businessName: business.name,
    users,
    roles,
    permissions,
  };
}

export async function action({ request }: Route.ActionArgs) {
  const user = await requireAuthenticatedUser(request);
  const formData = await request.formData();
  const intent = String(formData.get("intent") ?? "");

  try {
    if (intent === "createUser") {
      requirePermission(user, "users:manage");
      const roleIds = formData.getAll("roleIds").map((val) => Number(val));
      const parsed = createUserSchema.safeParse({
        name: formData.get("name"),
        email: formData.get("email"),
        password: formData.get("password"),
        roleIds,
        isActive: formData.get("isActive") === "on",
      });
      if (!parsed.success) {
        return {
          ok: false,
          message: parsed.error.issues[0]?.message ?? "Invalid user input.",
        };
      }
      await createUser(parsed.data);
      return { ok: true, message: "User account created successfully." };
    }

    if (intent === "updateUser") {
      requirePermission(user, "users:manage");
      const roleIds = formData.getAll("roleIds").map((val) => Number(val));
      const parsed = updateUserSchema.safeParse({
        userId: formData.get("userId"),
        name: formData.get("name"),
        email: formData.get("email"),
        password: formData.get("password"),
        roleIds,
        isActive: formData.get("isActive") === "on",
      });
      if (!parsed.success) {
        return {
          ok: false,
          message: parsed.error.issues[0]?.message ?? "Invalid user update input.",
        };
      }
      await updateUser(parsed.data, user.id);
      return { ok: true, message: "User account updated successfully." };
    }

    if (intent === "deleteUser") {
      requirePermission(user, "users:manage");
      const targetUserId = Number(formData.get("userId"));
      if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
        return { ok: false, message: "Invalid user ID." };
      }
      await deleteUser(targetUserId, user.id);
      return { ok: true, message: "User deleted successfully." };
    }

    if (intent === "updateRolePermissions") {
      requirePermission(user, "roles:manage");
      const parsed = updateRolePermissionsSchema.safeParse({
        roleId: formData.get("roleId"),
        permissions: formData.getAll("permissions").map(String),
      });
      if (!parsed.success) {
        return {
          ok: false,
          message:
            parsed.error.issues[0]?.message ?? "Invalid role permissions input.",
        };
      }
      await updateRolePermissions(parsed.data);
      return { ok: true, message: "Role permissions updated successfully." };
    }

    return { ok: false, message: "Unsupported action." };
  } catch (error) {
    return { ok: false, message: toSafeErrorMessage(error) };
  }
}

export default function UsersPage({ loaderData }: Route.ComponentProps) {
  const { user, businessName, users, roles, permissions } = loaderData;
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const { notify } = useToast();

  const canManageUsers = hasPermission(user, "users:manage");
  const canManageRoles = hasPermission(user, "roles:manage");
  const isBusy = navigation.state === "submitting";

  const [userDialogOpen, setUserDialogOpen] = React.useState(false);
  const [editingUser, setEditingUser] = React.useState<UserDTO | null>(null);

  React.useEffect(() => {
    if (!actionData) return;
    notify({
      type: actionData.ok ? "success" : "error",
      title: actionData.ok ? "Updated" : "Error",
      description: actionData.message,
    });
    if (actionData.ok) {
      setUserDialogOpen(false);
      setEditingUser(null);
    }
  }, [actionData, notify]);

  function openCreateUser(): void {
    setEditingUser(null);
    setUserDialogOpen(true);
  }

  function openEditUser(target: UserDTO): void {
    setEditingUser(target);
    setUserDialogOpen(true);
  }

  return (
    <AppLayout user={user} businessName={businessName}>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              User & Role Management
            </h1>
            <p className="text-sm text-muted-foreground">
              Manage staff accounts, role assignments, and server-enforced RBAC permissions.
            </p>
          </div>
          {canManageUsers ? (
            <Button type="button" onClick={openCreateUser}>
              <UserPlus className="h-4 w-4" />
              Create User
            </Button>
          ) : null}
        </div>

        <Tabs defaultValue="users">
          <TabsList>
            <TabsTrigger value="users">Users ({users.length})</TabsTrigger>
            <TabsTrigger value="roles">Roles & Permissions ({roles.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="users">
            <Card>
              <CardHeader>
                <CardTitle>System Users</CardTitle>
                <CardDescription>
                  Passwords are hashed with bcrypt and never stored or returned in plain text.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Roles</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Created</TableHead>
                      {canManageUsers ? (
                        <TableHead className="text-right">Actions</TableHead>
                      ) : null}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {users.map((u) => (
                      <TableRow key={u.id}>
                        <TableCell className="font-medium">{u.name}</TableCell>
                        <TableCell>{u.email}</TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {u.roles.map((r) => (
                              <Badge key={r.id} variant="outline">
                                {r.name}
                              </Badge>
                            ))}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant={u.isActive ? "success" : "destructive"}>
                            {u.isActive ? "Active" : "Inactive"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {formatDateTime(u.createdAt)}
                        </TableCell>
                        {canManageUsers ? (
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1.5">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => openEditUser(u)}
                                aria-label={`Edit ${u.name}`}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>

                              {u.id !== user.id ? (
                                <AlertDialog>
                                  <AlertDialogTrigger asChild>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      aria-label={`Delete ${u.name}`}
                                    >
                                      <Trash2 className="h-4 w-4 text-destructive" />
                                    </Button>
                                  </AlertDialogTrigger>
                                  <AlertDialogContent>
                                    <AlertDialogHeader>
                                      <AlertDialogTitle>
                                        Delete user "{u.name}"?
                                      </AlertDialogTitle>
                                      <AlertDialogDescription>
                                        This revokes access immediately. Users who
                                        have processed sales cannot be deleted;
                                        deactivate them instead.
                                      </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                      <AlertDialogCancel />
                                      <Form method="post">
                                        <input
                                          type="hidden"
                                          name="intent"
                                          value="deleteUser"
                                        />
                                        <input
                                          type="hidden"
                                          name="userId"
                                          value={u.id}
                                        />
                                        <AlertDialogAction />
                                      </Form>
                                    </AlertDialogFooter>
                                  </AlertDialogContent>
                                </AlertDialog>
                              ) : null}
                            </div>
                          </TableCell>
                        ) : null}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="roles" className="space-y-4">
            {roles.map((role) => {
              const isSystemAdmin = role.name === "ADMIN";
              return (
                <Card key={role.id}>
                  <CardHeader className="flex flex-row items-center justify-between">
                    <div>
                      <CardTitle className="flex items-center gap-2 text-base">
                        <ShieldCheck className="h-4 w-4 text-primary" />
                        {role.name}
                      </CardTitle>
                      <CardDescription>{role.description}</CardDescription>
                    </div>
                    <Badge variant="secondary">
                      {role.permissions.length} permissions
                    </Badge>
                  </CardHeader>
                  <CardContent>
                    <Form method="post" className="space-y-4">
                      <input
                        type="hidden"
                        name="intent"
                        value="updateRolePermissions"
                      />
                      <input type="hidden" name="roleId" value={role.id} />

                      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {permissions.map((perm) => {
                          const checked = role.permissions.includes(perm.code);
                          return (
                            <label
                              key={perm.id}
                              className="flex items-start gap-2.5 rounded-lg border p-2.5 text-sm"
                            >
                              <input
                                type="checkbox"
                                name="permissions"
                                value={perm.code}
                                defaultChecked={checked}
                                disabled={!canManageRoles || isSystemAdmin}
                                className="mt-1 h-4 w-4 accent-primary"
                              />
                              <div>
                                <p className="font-mono text-xs font-semibold">
                                  {perm.code}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  {perm.description}
                                </p>
                              </div>
                            </label>
                          );
                        })}
                      </div>

                      {canManageRoles && !isSystemAdmin ? (
                        <div className="flex justify-end">
                          <Button type="submit" size="sm" disabled={isBusy}>
                            Save {role.name} Permissions
                          </Button>
                        </div>
                      ) : null}
                    </Form>
                  </CardContent>
                </Card>
              );
            })}
          </TabsContent>
        </Tabs>
      </div>

      {/* Create / Edit User Dialog */}
      <Dialog open={userDialogOpen} onOpenChange={setUserDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingUser ? "Edit User Account" : "Create User Account"}
            </DialogTitle>
            <DialogDescription>
              Assign roles and credentials securely.
            </DialogDescription>
          </DialogHeader>
          <Form method="post" className="space-y-4">
            <input
              type="hidden"
              name="intent"
              value={editingUser ? "updateUser" : "createUser"}
            />
            {editingUser ? (
              <input type="hidden" name="userId" value={editingUser.id} />
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="user-name">Full Name</Label>
              <Input
                id="user-name"
                name="name"
                required
                defaultValue={editingUser?.name ?? ""}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="user-email">Email</Label>
              <Input
                id="user-email"
                name="email"
                type="email"
                required
                defaultValue={editingUser?.email ?? ""}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="user-password">
                {editingUser
                  ? "New Password (leave blank to keep current)"
                  : "Password (min 8 chars)"}
              </Label>
              <Input
                id="user-password"
                name="password"
                type="password"
                required={!editingUser}
                minLength={8}
              />
            </div>

            <div className="space-y-2">
              <Label>Assigned Roles</Label>
              <div className="grid grid-cols-2 gap-2">
                {roles.map((role) => {
                  const hasRole =
                    editingUser?.roles.some((r) => r.id === role.id) ?? false;
                  return (
                    <label
                      key={role.id}
                      className="flex items-center gap-2 rounded-md border p-2 text-sm"
                    >
                      <input
                        type="checkbox"
                        name="roleIds"
                        value={role.id}
                        defaultChecked={hasRole}
                        className="h-4 w-4 accent-primary"
                      />
                      <span>{role.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="isActive"
                defaultChecked={editingUser?.isActive ?? true}
                className="h-4 w-4 accent-primary"
              />
              <span>Account is active</span>
            </label>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setUserDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isBusy}>
                {isBusy
                  ? "Saving..."
                  : editingUser
                    ? "Save User"
                    : "Create User"}
              </Button>
            </DialogFooter>
          </Form>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
