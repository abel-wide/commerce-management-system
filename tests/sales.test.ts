import { describe, expect, it, vi } from "vitest";
import type { AppDatabase } from "~/db/index.server";
import {
  AppError,
  AuthorizationError,
  NotFoundError,
} from "~/services/errors.server";
import {
  calculateSaleTotals,
  createCustomerOrder,
  createSale,
  generateReceiptNumber,
  normalizeSaleItems,
} from "~/services/sales.server";
import type { AuthenticatedUser } from "~/types/commerce";

const managerUser: AuthenticatedUser = {
  id: 2,
  name: "Manager",
  email: "manager@commerce.local",
  isActive: true,
  roles: ["MANAGER"],
  permissions: ["sales:read", "sales:create", "sales:discount"],
};

const cashierUser: AuthenticatedUser = {
  id: 3,
  name: "Cashier",
  email: "cashier@commerce.local",
  isActive: true,
  roles: ["CASHIER"],
  permissions: ["sales:read", "sales:create"],
};

describe("Sales Calculations & Normalization", () => {
  it("computes subtotal, discount amount, and net total accurately", () => {
    expect(calculateSaleTotals([100, 49.99], 10)).toEqual({
      subtotal: 149.99,
      discountPercent: 10,
      discountAmount: 15,
      totalAmount: 134.99,
    });

    expect(calculateSaleTotals([25.5, 24.5], 0)).toEqual({
      subtotal: 50,
      discountPercent: 0,
      discountAmount: 0,
      totalAmount: 50,
    });
  });

  it("rejects out-of-range discount percentages", () => {
    expect(() => calculateSaleTotals([100], -5)).toThrow(AppError);
    expect(() => calculateSaleTotals([100], 105)).toThrow(AppError);
  });

  it("merges duplicate product items and formats receipt numbers", () => {
    expect(
      normalizeSaleItems([
        { productId: 1, quantity: 2 },
        { productId: 2, quantity: 1 },
        { productId: 1, quantity: 3 },
      ])
    ).toEqual([
      { productId: 1, quantity: 5 },
      { productId: 2, quantity: 1 },
    ]);

    const receipt = generateReceiptNumber(new Date("2026-12-06T10:00:00Z"));
    expect(receipt).toMatch(/^REC-20261206-\d{6}$/);
  });
});

describe("createSale Transactional Business Logic", () => {
  it("forbids discounting when user lacks sales:discount permission", async () => {
    await expect(
      createSale(
        {
          customerName: "Walk-in",
          discountPercent: 15,
          paymentMethod: "CASH",
          items: [{ productId: 1, quantity: 1 }],
        },
        cashierUser
      )
    ).rejects.toThrow(AuthorizationError);
  });

  it("rejects sale when requested quantity exceeds available stock", async () => {
    const mockTx = {
      query: {
        products: {
          findFirst: vi.fn().mockResolvedValue({
            id: 1,
            name: "Laptop",
            sellingPrice: "899.00",
            quantity: 2,
            isActive: true,
          }),
        },
      },
    };
    const mockDb = {
      transaction: vi.fn(async (cb: (tx: typeof mockTx) => Promise<unknown>) =>
        cb(mockTx)
      ),
    } as unknown as AppDatabase;

    await expect(
      createSale(
        {
          customerName: "Walk-in",
          discountPercent: 0,
          paymentMethod: "CASH",
          items: [{ productId: 1, quantity: 5 }],
        },
        managerUser,
        mockDb
      )
    ).rejects.toThrow(/Insufficient stock/);
  });

  it("rejects sale when product is missing or inactive", async () => {
    const mockTx = {
      query: {
        products: {
          findFirst: vi.fn().mockResolvedValue(undefined),
        },
      },
    };
    const mockDb = {
      transaction: vi.fn(async (cb: (tx: typeof mockTx) => Promise<unknown>) =>
        cb(mockTx)
      ),
    } as unknown as AppDatabase;

    await expect(
      createSale(
        {
          customerName: "Walk-in",
          discountPercent: 0,
          paymentMethod: "CARD",
          items: [{ productId: 404, quantity: 1 }],
        },
        managerUser,
        mockDb
      )
    ).rejects.toThrow(NotFoundError);
  });

  it("executes sale transactionally, deducts stock, and writes receipt + movements", async () => {
    const insertedValues: unknown[] = [];
    const insertMock = vi.fn().mockImplementation(() => ({
      values: vi.fn().mockImplementation(async (val: unknown) => {
        insertedValues.push(val);
        return [{ insertId: 55 }];
      }),
    }));
    const updateWhereMock = vi.fn().mockResolvedValue(undefined);
    const updateSetMock = vi.fn().mockReturnValue({ where: updateWhereMock });
    const updateMock = vi.fn().mockReturnValue({ set: updateSetMock });

    const mockTx = {
      query: {
        products: {
          findFirst: vi.fn().mockResolvedValue({
            id: 10,
            name: "USB-C Dock",
            sellingPrice: "50.00",
            quantity: 8,
            isActive: true,
          }),
        },
      },
      insert: insertMock,
      update: updateMock,
    };

    const now = new Date("2026-12-06T12:00:00Z");
    const selectMock = vi.fn().mockImplementation(() => ({
      from: vi.fn().mockImplementation(() => ({
        innerJoin: vi.fn().mockImplementation(() => ({
          where: vi.fn().mockImplementation(() => ({
            limit: vi.fn().mockResolvedValue([
              {
                id: 55,
                receiptNumber: "REC-20261206-123456",
                cashierId: managerUser.id,
                cashierName: managerUser.name,
                customerId: null,
                customerName: "Dawit",
                orderChannel: "POS",
                orderStatus: "COMPLETED",
                shippingAddress: null,
                subtotal: "100.00",
                discountPercent: "10.00",
                discountAmount: "10.00",
                totalAmount: "90.00",
                paymentMethod: "CARD",
                notes: null,
                createdAt: now,
              },
            ]),
          })),
        })),
        where: vi.fn().mockResolvedValue([
          {
            id: 1,
            saleId: 55,
            productId: 10,
            productNameSnapshot: "USB-C Dock",
            quantity: 2,
            unitPrice: "50.00",
            lineTotal: "100.00",
          },
        ]),
      })),
    }));

    const mockDb = {
      transaction: vi.fn(async (cb: (tx: typeof mockTx) => Promise<unknown>) =>
        cb(mockTx)
      ),
      select: selectMock,
    } as unknown as AppDatabase;

    const receipt = await createSale(
      {
        customerName: "Dawit",
        discountPercent: 10,
        paymentMethod: "CARD",
        items: [{ productId: 10, quantity: 2 }],
      },
      managerUser,
      mockDb
    );

    expect(receipt.id).toBe(55);
    expect(receipt.totalAmount).toBe(90);
    expect(receipt.items).toHaveLength(1);
    expect(updateSetMock).toHaveBeenCalledWith({ quantity: 6 });
    expect(insertedValues.length).toBe(3); // sale + saleItem + inventoryMovement
  });

  it("places an online customer order transactionally and decrements stock", async () => {
    const customerUser: AuthenticatedUser = {
      id: 9,
      name: "Abebe",
      email: "abebe@commerce.local",
      isActive: true,
      roles: ["CUSTOMER"],
      permissions: [],
    };
    const insertedValues: unknown[] = [];
    const insertMock = vi.fn().mockImplementation(() => ({
      values: vi.fn().mockImplementation(async (val: unknown) => {
        insertedValues.push(val);
        return [{ insertId: 77 }];
      }),
    }));
    const updateWhereMock = vi.fn().mockResolvedValue(undefined);
    const updateSetMock = vi.fn().mockReturnValue({ where: updateWhereMock });
    const updateMock = vi.fn().mockReturnValue({ set: updateSetMock });

    const mockTx = {
      query: {
        products: {
          findFirst: vi.fn().mockResolvedValue({
            id: 3,
            name: "Air Max 2090 Runner",
            sellingPrice: "129.99",
            quantity: 10,
            isActive: true,
          }),
        },
      },
      insert: insertMock,
      update: updateMock,
    };

    const now = new Date("2026-12-06T14:00:00Z");
    const selectMock = vi.fn().mockImplementation(() => ({
      from: vi.fn().mockImplementation(() => ({
        innerJoin: vi.fn().mockImplementation(() => ({
          where: vi.fn().mockImplementation(() => ({
            limit: vi.fn().mockResolvedValue([
              {
                id: 77,
                receiptNumber: "REC-20261206-654321",
                cashierId: customerUser.id,
                cashierName: customerUser.name,
                customerId: customerUser.id,
                customerName: "Abebe",
                orderChannel: "ONLINE",
                orderStatus: "PROCESSING",
                shippingAddress: "Bole, Addis Ababa",
                subtotal: "259.98",
                discountPercent: "0.00",
                discountAmount: "0.00",
                totalAmount: "259.98",
                paymentMethod: "CARD",
                notes: null,
                createdAt: now,
              },
            ]),
          })),
        })),
        where: vi.fn().mockResolvedValue([
          {
            id: 1,
            saleId: 77,
            productId: 3,
            productNameSnapshot: "Air Max 2090 Runner",
            quantity: 2,
            unitPrice: "129.99",
            lineTotal: "259.98",
          },
        ]),
      })),
    }));

    const mockDb = {
      transaction: vi.fn(async (cb: (tx: typeof mockTx) => Promise<unknown>) =>
        cb(mockTx)
      ),
      select: selectMock,
    } as unknown as AppDatabase;

    const order = await createCustomerOrder(
      {
        customerName: "Abebe",
        shippingAddress: "Bole, Addis Ababa",
        paymentMethod: "CARD",
        items: [{ productId: 3, quantity: 2 }],
      },
      customerUser,
      mockDb
    );

    expect(order.orderChannel).toBe("ONLINE");
    expect(order.totalAmount).toBe(259.98);
    expect(updateSetMock).toHaveBeenCalledWith({ quantity: 8 });
    expect(insertedValues.length).toBe(3);
  });
});
