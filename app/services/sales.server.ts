import { and, desc, eq, gte, like, lte, or } from "drizzle-orm";
import { getDb, type AppDatabase } from "~/db/index.server";
import { inventoryMovements, products, saleItems, sales, users } from "~/db/schema";
import { toMoneyNumber } from "~/lib/utils";
import type { CreateSaleInput } from "~/schemas/sales.schema";
import type { AuthenticatedUser, SaleDTO, SaleItemDTO } from "~/types/commerce";
import { AppError, NotFoundError } from "./errors.server";
import { assertPermission } from "./rbac.server";

export interface ComputedSaleLine {
  productId: number;
  productNameSnapshot: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface ComputedSaleTotals {
  subtotal: number;
  discountPercent: number;
  discountAmount: number;
  totalAmount: number;
}

export interface SalesFilterOptions {
  search?: string;
  paymentMethod?: string;
  startDate?: string;
  endDate?: string;
}

/**
 * Calculates sale subtotal, discount amount, and final total cleanly rounded to 2 decimals.
 */
export function calculateSaleTotals(
  lineTotals: number[],
  discountPercent: number
): ComputedSaleTotals {
  if (discountPercent < 0 || discountPercent > 100) {
    throw new AppError("Discount percentage must be between 0 and 100.", 400);
  }
  const rawSubtotal = lineTotals.reduce((acc, value) => acc + value, 0);
  const subtotal = Math.round(rawSubtotal * 100) / 100;
  const discountAmount =
    Math.round(subtotal * (discountPercent / 100) * 100) / 100;
  const totalAmount = Math.max(
    0,
    Math.round((subtotal - discountAmount) * 100) / 100
  );

  return {
    subtotal,
    discountPercent: Math.round(discountPercent * 100) / 100,
    discountAmount,
    totalAmount,
  };
}

/**
 * Generates a unique receipt number formatted as REC-YYYYMMDD-XXXXXX.
 */
export function generateReceiptNumber(now = new Date()): string {
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const randomSuffix = Math.floor(100000 + Math.random() * 900000);
  return `REC-${yyyy}${mm}${dd}-${randomSuffix}`;
}

/**
 * Merges duplicate product lines in a single cart payload so stock checks are exact.
 */
export function normalizeSaleItems(
  items: CreateSaleInput["items"]
): Array<{ productId: number; quantity: number }> {
  const byProduct = new Map<number, number>();
  for (const item of items) {
    byProduct.set(item.productId, (byProduct.get(item.productId) ?? 0) + item.quantity);
  }
  return Array.from(byProduct.entries()).map(([productId, quantity]) => ({
    productId,
    quantity,
  }));
}

/**
 * Processes a new sale inside an atomic MySQL transaction:
 * - Enforces sales:create and (when discount > 0) sales:discount permissions
 * - Reads authoritative unit prices and stock from MySQL
 * - Prevents overselling (insufficient stock throws AppError & rolls back)
 * - Decrements product quantities and logs inventory_movements
 */
export async function createSale(
  input: CreateSaleInput,
  actor: AuthenticatedUser,
  database?: AppDatabase
): Promise<SaleDTO> {
  assertPermission(actor, "sales:create");
  if (input.discountPercent > 0) {
    assertPermission(
      actor,
      "sales:discount",
      "You are not permitted to apply discounts to sales."
    );
  }

  const normalizedItems = normalizeSaleItems(input.items);
  if (normalizedItems.length === 0) {
    throw new AppError("Cannot create a sale with no items.", 400);
  }

  const db = database ?? getDb();

  const createdSaleId = await db.transaction(async (tx) => {
    const computedLines: Array<
      ComputedSaleLine & { previousQuantity: number; newQuantity: number }
    > = [];

    for (const item of normalizedItems) {
      const product = await tx.query.products.findFirst({
        where: eq(products.id, item.productId),
      });

      if (!product || !product.isActive) {
        throw new NotFoundError(
          `Product #${item.productId} is unavailable or does not exist.`
        );
      }

      if (product.quantity < item.quantity) {
        throw new AppError(
          `Insufficient stock for "${product.name}". Available: ${product.quantity}, requested: ${item.quantity}.`,
          400
        );
      }

      const unitPrice = toMoneyNumber(product.sellingPrice);
      const lineTotal = Math.round(unitPrice * item.quantity * 100) / 100;

      computedLines.push({
        productId: product.id,
        productNameSnapshot: product.name,
        quantity: item.quantity,
        unitPrice,
        lineTotal,
        previousQuantity: product.quantity,
        newQuantity: product.quantity - item.quantity,
      });
    }

    const totals = calculateSaleTotals(
      computedLines.map((line) => line.lineTotal),
      input.discountPercent
    );

    const receiptNumber = generateReceiptNumber();

    const [saleInsert] = await tx.insert(sales).values({
      receiptNumber,
      cashierId: actor.id,
      customerName: input.customerName.trim() || "Walk-in Customer",
      subtotal: totals.subtotal.toFixed(2),
      discountPercent: totals.discountPercent.toFixed(2),
      discountAmount: totals.discountAmount.toFixed(2),
      totalAmount: totals.totalAmount.toFixed(2),
      paymentMethod: input.paymentMethod,
      notes: input.notes?.trim() || null,
    });

    const saleId = Number(saleInsert.insertId);

    for (const line of computedLines) {
      await tx.insert(saleItems).values({
        saleId,
        productId: line.productId,
        productNameSnapshot: line.productNameSnapshot,
        quantity: line.quantity,
        unitPrice: line.unitPrice.toFixed(2),
        lineTotal: line.lineTotal.toFixed(2),
      });

      await tx
        .update(products)
        .set({ quantity: line.newQuantity })
        .where(eq(products.id, line.productId));

      await tx.insert(inventoryMovements).values({
        productId: line.productId,
        userId: actor.id,
        saleId,
        movementType: "SALE",
        quantityChange: -line.quantity,
        previousQuantity: line.previousQuantity,
        newQuantity: line.newQuantity,
        reason: `Sale receipt ${receiptNumber}`,
      });
    }

    return saleId;
  });

  return getSaleById(createdSaleId, db);
}

/**
 * Lists sales history with optional search, payment method, and date range filtering.
 */
export async function listSales(
  filters: SalesFilterOptions = {},
  database?: AppDatabase
): Promise<SaleDTO[]> {
  const db = database ?? getDb();
  const conditions = [];

  if (filters.search && filters.search.trim().length > 0) {
    const term = `%${filters.search.trim()}%`;
    conditions.push(
      or(like(sales.receiptNumber, term), like(sales.customerName, term))
    );
  }

  if (
    filters.paymentMethod &&
    ["CASH", "CARD", "TRANSFER", "MOBILE"].includes(filters.paymentMethod)
  ) {
    conditions.push(
      eq(
        sales.paymentMethod,
        filters.paymentMethod as "CASH" | "CARD" | "TRANSFER" | "MOBILE"
      )
    );
  }

  if (filters.startDate) {
    const start = new Date(filters.startDate);
    if (!Number.isNaN(start.getTime())) {
      conditions.push(gte(sales.createdAt, start));
    }
  }

  if (filters.endDate) {
    const end = new Date(filters.endDate);
    if (!Number.isNaN(end.getTime())) {
      end.setHours(23, 59, 59, 999);
      conditions.push(lte(sales.createdAt, end));
    }
  }

  const rows = await db
    .select({
      id: sales.id,
      receiptNumber: sales.receiptNumber,
      cashierId: sales.cashierId,
      cashierName: users.name,
      customerName: sales.customerName,
      subtotal: sales.subtotal,
      discountPercent: sales.discountPercent,
      discountAmount: sales.discountAmount,
      totalAmount: sales.totalAmount,
      paymentMethod: sales.paymentMethod,
      notes: sales.notes,
      createdAt: sales.createdAt,
    })
    .from(sales)
    .innerJoin(users, eq(sales.cashierId, users.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(sales.createdAt), desc(sales.id))
    .limit(150);

  return rows.map((row) => ({
    id: row.id,
    receiptNumber: row.receiptNumber,
    cashierId: row.cashierId,
    cashierName: row.cashierName,
    customerName: row.customerName,
    subtotal: toMoneyNumber(row.subtotal),
    discountPercent: toMoneyNumber(row.discountPercent),
    discountAmount: toMoneyNumber(row.discountAmount),
    totalAmount: toMoneyNumber(row.totalAmount),
    paymentMethod: row.paymentMethod,
    notes: row.notes ?? null,
    createdAt: row.createdAt.toISOString(),
  }));
}

/**
 * Retrieves a complete sale receipt including all line items.
 */
export async function getSaleById(
  saleId: number,
  database?: AppDatabase
): Promise<SaleDTO> {
  const db = database ?? getDb();

  const saleRows = await db
    .select({
      id: sales.id,
      receiptNumber: sales.receiptNumber,
      cashierId: sales.cashierId,
      cashierName: users.name,
      customerName: sales.customerName,
      subtotal: sales.subtotal,
      discountPercent: sales.discountPercent,
      discountAmount: sales.discountAmount,
      totalAmount: sales.totalAmount,
      paymentMethod: sales.paymentMethod,
      notes: sales.notes,
      createdAt: sales.createdAt,
    })
    .from(sales)
    .innerJoin(users, eq(sales.cashierId, users.id))
    .where(eq(sales.id, saleId))
    .limit(1);

  const sale = saleRows[0];
  if (!sale) {
    throw new NotFoundError(`Sale receipt #${saleId} was not found.`);
  }

  const itemRows = await db
    .select()
    .from(saleItems)
    .where(eq(saleItems.saleId, sale.id));

  const items: SaleItemDTO[] = itemRows.map((item) => ({
    id: item.id,
    saleId: item.saleId,
    productId: item.productId,
    productNameSnapshot: item.productNameSnapshot,
    quantity: item.quantity,
    unitPrice: toMoneyNumber(item.unitPrice),
    lineTotal: toMoneyNumber(item.lineTotal),
  }));

  return {
    id: sale.id,
    receiptNumber: sale.receiptNumber,
    cashierId: sale.cashierId,
    cashierName: sale.cashierName,
    customerName: sale.customerName,
    subtotal: toMoneyNumber(sale.subtotal),
    discountPercent: toMoneyNumber(sale.discountPercent),
    discountAmount: toMoneyNumber(sale.discountAmount),
    totalAmount: toMoneyNumber(sale.totalAmount),
    paymentMethod: sale.paymentMethod,
    notes: sale.notes ?? null,
    createdAt: sale.createdAt.toISOString(),
    items,
  };
}
