import { describe, expect, it } from "vitest";
import { loginSchema, registerCustomerSchema } from "~/schemas/auth.schema";
import { inventoryAdjustmentSchema } from "~/schemas/inventory.schema";
import { categorySchema, productSchema } from "~/schemas/product.schema";
import { createSaleSchema, customerCheckoutSchema } from "~/schemas/sales.schema";
import { createUserSchema, updateRolePermissionsSchema } from "~/schemas/user.schema";

describe("Zod v4 Validation Schemas", () => {
  it("validates login and customer registration credentials", () => {
    expect(
      loginSchema.safeParse({ email: "admin@commerce.local", password: "Secret123" })
        .success
    ).toBe(true);
    expect(
      loginSchema.safeParse({ email: "not-an-email", password: "123" }).success
    ).toBe(false);

    expect(
      registerCustomerSchema.safeParse({
        name: "Dawit",
        email: "dawit@commerce.local",
        password: "Password@123",
        confirmPassword: "Password@123",
      }).success
    ).toBe(true);
    expect(
      registerCustomerSchema.safeParse({
        name: "Dawit",
        email: "dawit@commerce.local",
        password: "Password@123",
        confirmPassword: "Different@123",
      }).success
    ).toBe(false);

    expect(
      customerCheckoutSchema.safeParse({
        customerName: "Dawit",
        shippingAddress: "Bole Sub-City, Addis Ababa",
        paymentMethod: "CARD",
        items: [{ productId: 1, quantity: 2 }],
      }).success
    ).toBe(true);
  });

  it("validates product creation and rejects sellingPrice < purchasePrice", () => {
    const valid = productSchema.safeParse({
      sku: "ELC-900",
      name: "Monitor Stand",
      categoryId: "1",
      purchasePrice: "25.00",
      sellingPrice: "45.00",
      quantity: "10",
      lowStockThreshold: "3",
      imageUrl: "https://example.com/stand.png",
    });
    expect(valid.success).toBe(true);

    const invalidMargin = productSchema.safeParse({
      sku: "ELC-900",
      name: "Monitor Stand",
      categoryId: 1,
      purchasePrice: 50,
      sellingPrice: 40,
      quantity: 10,
    });
    expect(invalidMargin.success).toBe(false);
  });

  it("validates categories and inventory adjustments", () => {
    expect(categorySchema.safeParse({ name: "Electronics" }).success).toBe(true);
    expect(categorySchema.safeParse({ name: "A" }).success).toBe(false);

    expect(
      inventoryAdjustmentSchema.safeParse({
        productId: 2,
        movementType: "IN",
        quantity: 15,
        reason: "Restock shipment",
      }).success
    ).toBe(true);

    expect(
      inventoryAdjustmentSchema.safeParse({
        productId: 2,
        movementType: "INVALID",
        quantity: -5,
        reason: "ok",
      }).success
    ).toBe(false);
  });

  it("validates sales payloads and rejects empty carts or invalid discounts", () => {
    const okSale = createSaleSchema.safeParse({
      customerName: "Abebe",
      discountPercent: 10,
      paymentMethod: "CARD",
      items: [{ productId: 1, quantity: 2 }],
    });
    expect(okSale.success).toBe(true);

    const emptyCart = createSaleSchema.safeParse({
      customerName: "Abebe",
      discountPercent: 0,
      paymentMethod: "CASH",
      items: [],
    });
    expect(emptyCart.success).toBe(false);

    const badDiscount = createSaleSchema.safeParse({
      customerName: "Abebe",
      discountPercent: 120,
      paymentMethod: "CASH",
      items: [{ productId: 1, quantity: 1 }],
    });
    expect(badDiscount.success).toBe(false);
  });

  it("validates user creation and role permission assignments", () => {
    expect(
      createUserSchema.safeParse({
        name: "Jane Doe",
        email: "jane@commerce.local",
        password: "Password@123",
        roleIds: [1],
      }).success
    ).toBe(true);

    expect(
      updateRolePermissionsSchema.safeParse({
        roleId: 2,
        permissions: ["sales:read", "sales:create"],
      }).success
    ).toBe(true);

    expect(
      updateRolePermissionsSchema.safeParse({
        roleId: 2,
        permissions: ["invalid:perm"],
      }).success
    ).toBe(false);
  });
});
