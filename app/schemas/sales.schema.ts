import { z } from "zod";

export const saleItemInputSchema = z.object({
  productId: z.coerce
    .number()
    .int()
    .positive("Product ID must be positive"),
  quantity: z.coerce
    .number()
    .int("Quantity must be a whole number")
    .positive("Quantity must be at least 1"),
});

export const createSaleSchema = z.object({
  customerName: z
    .string()
    .trim()
    .min(1, "Customer name is required")
    .max(120, "Customer name cannot exceed 120 characters")
    .default("Walk-in Customer"),
  discountPercent: z.coerce
    .number()
    .min(0, "Discount cannot be negative")
    .max(100, "Discount cannot exceed 100%")
    .default(0),
  paymentMethod: z.enum(["CASH", "CARD", "TRANSFER", "MOBILE"], {
    message: "Invalid payment method",
  }),
  notes: z
    .string()
    .trim()
    .max(255, "Notes cannot exceed 255 characters")
    .optional()
    .or(z.literal("")),
  items: z
    .array(saleItemInputSchema)
    .min(1, "At least one product must be added to the sale"),
});

export type SaleItemInput = z.infer<typeof saleItemInputSchema>;
export type CreateSaleInput = z.infer<typeof createSaleSchema>;
