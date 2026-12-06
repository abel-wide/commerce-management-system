import { desc, eq, sql } from "drizzle-orm";
import { getDb, type AppDatabase } from "~/db/index.server";
import { inventoryMovements, products, users } from "~/db/schema";
import type { InventoryAdjustmentInput } from "~/schemas/inventory.schema";
import type { InventoryMovementDTO, InventoryMovementType, ProductDTO } from "~/types/commerce";
import { AppError, NotFoundError } from "./errors.server";
import { listProducts } from "./product.server";

export interface StockCalculationResult {
  previousQuantity: number;
  newQuantity: number;
  quantityChange: number;
}

/**
 * Pure calculation for inventory stock transitions.
 * Ensures stock quantities never fall below zero.
 */
export function computeInventoryTransition(
  currentQuantity: number,
  movementType: Extract<InventoryMovementType, "IN" | "OUT" | "ADJUSTMENT">,
  quantityInput: number
): StockCalculationResult {
  if (!Number.isInteger(quantityInput) || quantityInput < 0) {
    throw new AppError("Quantity must be a non-negative integer.", 400);
  }

  if (movementType === "IN") {
    if (quantityInput === 0) {
      throw new AppError("Stock-in quantity must be greater than zero.", 400);
    }
    const newQuantity = currentQuantity + quantityInput;
    return {
      previousQuantity: currentQuantity,
      newQuantity,
      quantityChange: quantityInput,
    };
  }

  if (movementType === "OUT") {
    if (quantityInput === 0) {
      throw new AppError("Stock-out quantity must be greater than zero.", 400);
    }
    const newQuantity = currentQuantity - quantityInput;
    if (newQuantity < 0) {
      throw new AppError(
        `Insufficient stock: available ${currentQuantity}, requested removal ${quantityInput}.`,
        400
      );
    }
    return {
      previousQuantity: currentQuantity,
      newQuantity,
      quantityChange: -quantityInput,
    };
  }

  // ADJUSTMENT sets the exact physical count
  const newQuantity = quantityInput;
  return {
    previousQuantity: currentQuantity,
    newQuantity,
    quantityChange: newQuantity - currentQuantity,
  };
}

/**
 * Adjusts product stock atomically inside a MySQL transaction and appends an inventory movement log.
 */
export async function adjustInventory(
  input: InventoryAdjustmentInput,
  actorUserId: number,
  database?: AppDatabase
): Promise<StockCalculationResult> {
  const db = database ?? getDb();

  return db.transaction(async (tx) => {
    const productRow = await tx.query.products.findFirst({
      where: eq(products.id, input.productId),
    });

    if (!productRow) {
      throw new NotFoundError(`Product #${input.productId} was not found.`);
    }

    const transition = computeInventoryTransition(
      productRow.quantity,
      input.movementType,
      input.quantity
    );

    await tx
      .update(products)
      .set({ quantity: transition.newQuantity })
      .where(eq(products.id, productRow.id));

    await tx.insert(inventoryMovements).values({
      productId: productRow.id,
      userId: actorUserId,
      movementType: input.movementType,
      quantityChange: transition.quantityChange,
      previousQuantity: transition.previousQuantity,
      newQuantity: transition.newQuantity,
      reason: input.reason.trim(),
    });

    return transition;
  });
}

/**
 * Lists recent inventory movement logs joined with product and operator names.
 */
export async function listInventoryMovements(
  limit = 100,
  productId?: number,
  database?: AppDatabase
): Promise<InventoryMovementDTO[]> {
  const db = database ?? getDb();

  const rows = await db
    .select({
      id: inventoryMovements.id,
      productId: inventoryMovements.productId,
      productName: products.name,
      productSku: products.sku,
      userId: inventoryMovements.userId,
      userName: users.name,
      saleId: inventoryMovements.saleId,
      movementType: inventoryMovements.movementType,
      quantityChange: inventoryMovements.quantityChange,
      previousQuantity: inventoryMovements.previousQuantity,
      newQuantity: inventoryMovements.newQuantity,
      reason: inventoryMovements.reason,
      createdAt: inventoryMovements.createdAt,
    })
    .from(inventoryMovements)
    .innerJoin(products, eq(inventoryMovements.productId, products.id))
    .innerJoin(users, eq(inventoryMovements.userId, users.id))
    .where(productId ? eq(inventoryMovements.productId, productId) : undefined)
    .orderBy(desc(inventoryMovements.createdAt), desc(inventoryMovements.id))
    .limit(limit);

  return rows.map((row) => ({
    id: row.id,
    productId: row.productId,
    productName: row.productName,
    productSku: row.productSku,
    userId: row.userId,
    userName: row.userName,
    saleId: row.saleId ?? null,
    movementType: row.movementType,
    quantityChange: row.quantityChange,
    previousQuantity: row.previousQuantity,
    newQuantity: row.newQuantity,
    reason: row.reason,
    createdAt: row.createdAt.toISOString(),
  }));
}

/**
 * Returns active products whose stock is at or below their configured low-stock threshold.
 */
export async function getLowStockProducts(
  database?: AppDatabase
): Promise<ProductDTO[]> {
  const all = await listProducts({}, database);
  return all.filter((p) => p.quantity <= p.lowStockThreshold);
}

/**
 * Returns inventory summary totals directly from MySQL.
 */
export async function getInventoryTotals(database?: AppDatabase): Promise<{
  totalUnits: number;
  totalValue: number;
}> {
  const db = database ?? getDb();
  const [row] = await db
    .select({
      totalUnits: sql<number>`COALESCE(SUM(${products.quantity}), 0)`,
      totalValue: sql<number>`COALESCE(SUM(${products.quantity} * ${products.sellingPrice}), 0)`,
    })
    .from(products)
    .where(eq(products.isActive, true));

  return {
    totalUnits: Number(row?.totalUnits ?? 0),
    totalValue: Math.round(Number(row?.totalValue ?? 0) * 100) / 100,
  };
}
