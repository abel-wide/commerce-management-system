import { z } from "zod";

export const inventoryAdjustmentSchema = z.object({
  productId: z.coerce
    .number()
    .int("Product ID is required")
    .positive("Please select a valid product"),
  movementType: z.enum(["IN", "OUT", "ADJUSTMENT"], {
    message: "Movement type must be IN, OUT, or ADJUSTMENT",
  }),
  quantity: z.coerce
    .number()
    .int("Quantity must be a whole number")
    .min(0, "Quantity cannot be negative"),
  reason: z
    .string()
    .trim()
    .min(3, "Please provide a clear reason (at least 3 characters)")
    .max(255, "Reason cannot exceed 255 characters"),
});

export type InventoryAdjustmentInput = z.infer<typeof inventoryAdjustmentSchema>;
