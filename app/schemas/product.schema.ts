import { z } from "zod";

export const categorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Category name must be at least 2 characters")
    .max(100, "Category name cannot exceed 100 characters"),
  description: z
    .string()
    .trim()
    .max(255, "Description cannot exceed 255 characters")
    .optional()
    .or(z.literal("")),
});

export const productSchema = z
  .object({
    sku: z
      .string()
      .trim()
      .min(2, "SKU must be at least 2 characters")
      .max(64, "SKU cannot exceed 64 characters"),
    name: z
      .string()
      .trim()
      .min(2, "Product name must be at least 2 characters")
      .max(160, "Product name cannot exceed 160 characters"),
    description: z
      .string()
      .trim()
      .max(2000, "Description is too long")
      .optional()
      .or(z.literal("")),
    categoryId: z.coerce
      .number()
      .int("Category is required")
      .positive("Please select a valid category"),
    purchasePrice: z.coerce
      .number()
      .min(0, "Purchase price cannot be negative")
      .max(10_000_000, "Purchase price is out of range"),
    sellingPrice: z.coerce
      .number()
      .positive("Selling price must be greater than 0")
      .max(10_000_000, "Selling price is out of range"),
    quantity: z.coerce
      .number()
      .int("Quantity must be a whole number")
      .min(0, "Quantity cannot be negative"),
    lowStockThreshold: z.coerce
      .number()
      .int("Threshold must be a whole number")
      .min(0, "Threshold cannot be negative")
      .default(10),
    imageUrl: z
      .string()
      .trim()
      .url("Please enter a valid URL (https://...)")
      .max(500, "Image URL is too long")
      .optional()
      .or(z.literal("")),
    isActive: z.boolean().default(true),
  })
  .refine((data) => data.sellingPrice >= data.purchasePrice, {
    message: "Selling price should be greater than or equal to purchase price",
    path: ["sellingPrice"],
  });

export type CategoryInput = z.infer<typeof categorySchema>;
export type ProductInput = z.infer<typeof productSchema>;
