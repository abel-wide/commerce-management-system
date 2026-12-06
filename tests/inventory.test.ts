import { describe, expect, it, vi } from "vitest";
import type { AppDatabase } from "~/db/index.server";
import { AppError, NotFoundError } from "~/services/errors.server";
import {
  adjustInventory,
  computeInventoryTransition,
} from "~/services/inventory.server";

describe("Inventory Stock Transitions", () => {
  it("computes IN, OUT, and ADJUSTMENT transitions accurately", () => {
    expect(computeInventoryTransition(10, "IN", 5)).toEqual({
      previousQuantity: 10,
      newQuantity: 15,
      quantityChange: 5,
    });

    expect(computeInventoryTransition(10, "OUT", 4)).toEqual({
      previousQuantity: 10,
      newQuantity: 6,
      quantityChange: -4,
    });

    expect(computeInventoryTransition(10, "ADJUSTMENT", 3)).toEqual({
      previousQuantity: 10,
      newQuantity: 3,
      quantityChange: -7,
    });
  });

  it("throws AppError when stock-out would create negative inventory", () => {
    expect(() => computeInventoryTransition(3, "OUT", 5)).toThrow(AppError);
    expect(() => computeInventoryTransition(3, "IN", 0)).toThrow(AppError);
    expect(() => computeInventoryTransition(3, "OUT", 0)).toThrow(AppError);
  });
});

describe("adjustInventory Transactional Service", () => {
  it("updates product stock and inserts an inventory movement log inside a transaction", async () => {
    const whereMock = vi.fn().mockResolvedValue(undefined);
    const setMock = vi.fn().mockReturnValue({ where: whereMock });
    const updateMock = vi.fn().mockReturnValue({ set: setMock });
    const valuesMock = vi.fn().mockResolvedValue(undefined);
    const insertMock = vi.fn().mockReturnValue({ values: valuesMock });

    const mockTx = {
      query: {
        products: {
          findFirst: vi.fn().mockResolvedValue({
            id: 7,
            name: "Wireless Mouse",
            quantity: 20,
          }),
        },
      },
      update: updateMock,
      insert: insertMock,
    };

    const mockDb = {
      transaction: vi.fn(async (cb: (tx: typeof mockTx) => Promise<unknown>) =>
        cb(mockTx)
      ),
    } as unknown as AppDatabase;

    const result = await adjustInventory(
      {
        productId: 7,
        movementType: "IN",
        quantity: 12,
        reason: "Supplier PO #881",
      },
      1,
      mockDb
    );

    expect(result).toEqual({
      previousQuantity: 20,
      newQuantity: 32,
      quantityChange: 12,
    });
    expect(setMock).toHaveBeenCalledWith({ quantity: 32 });
    expect(valuesMock).toHaveBeenCalledWith(
      expect.objectContaining({
        productId: 7,
        userId: 1,
        movementType: "IN",
        quantityChange: 12,
        previousQuantity: 20,
        newQuantity: 32,
      })
    );
  });

  it("throws NotFoundError when product does not exist", async () => {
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
      adjustInventory(
        {
          productId: 999,
          movementType: "IN",
          quantity: 5,
          reason: "Missing item check",
        },
        1,
        mockDb
      )
    ).rejects.toThrow(NotFoundError);
  });
});
