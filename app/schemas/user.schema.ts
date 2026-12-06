import { z } from "zod";
import { PERMISSION_CODES } from "~/types/commerce";

export const createUserSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters")
    .max(120, "Name cannot exceed 120 characters"),
  email: z
    .string()
    .trim()
    .email("Please enter a valid email address")
    .max(180, "Email cannot exceed 180 characters"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(100, "Password is too long"),
  roleIds: z
    .array(z.coerce.number().int().positive())
    .min(1, "Assign at least one role"),
  isActive: z.boolean().default(true),
});

export const updateUserSchema = z.object({
  userId: z.coerce.number().int().positive(),
  name: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters")
    .max(120, "Name cannot exceed 120 characters"),
  email: z
    .string()
    .trim()
    .email("Please enter a valid email address")
    .max(180, "Email cannot exceed 180 characters"),
  password: z
    .string()
    .min(8, "New password must be at least 8 characters")
    .max(100)
    .optional()
    .or(z.literal("")),
  roleIds: z
    .array(z.coerce.number().int().positive())
    .min(1, "Assign at least one role"),
  isActive: z.boolean().default(true),
});

export const updateRolePermissionsSchema = z.object({
  roleId: z.coerce.number().int().positive(),
  permissions: z.array(z.enum(PERMISSION_CODES)),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type UpdateRolePermissionsInput = z.infer<typeof updateRolePermissionsSchema>;
