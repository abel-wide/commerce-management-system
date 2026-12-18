import { and, desc, eq, gte, like, lte, or } from "drizzle-orm";
import { getDb, type AppDatabase } from "~/db/index.server";
import { inventoryMovements, products, saleItems, sales, users } from "~/db/schema";
import { toMoneyNumber } from "~/lib/utils";
import type {
  CreateSaleInput,
  CustomerCheckoutInput,
} from "~/schemas/sales.schema";
import type {
  AuthenticatedUser,
  OrderStatus,
  SaleDTO,
  SaleItemDTO,
} from "~/types/commerce";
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
  orderChannel?: string;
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

async function executeSaleTransaction(
  params: {
    actorUserId: number;
    customerId: number | null;
    customerName: string;
    orderChannel: "POS" | "ONLINE";
    orderStatus: OrderStatus;
    shippingAddress: string | null;
    discountPercent: number;
    paymentMethod: "CASH" | "CARD" | "TRANSFER" | "MOBILE";
    notes: string | null;
    items: Array<{ productId: number; quantity: number }>;
  },
  db: AppDatabase
): Promise<number> {
  const normalizedItems = normalizeSaleItems(params.items);
  if (normalizedItems.length === 0) {
    throw new AppError("Cannot create an order with no items.", 400);
  }

  return db.transaction(async (tx) => {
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
      params.discountPercent
    );

    const receiptNumber = generateReceiptNumber();

    const [saleInsert] = await tx.insert(sales).values({
      receiptNumber,
      cashierId: params.actorUserId,
      customerId: params.customerId,
      customerName: params.customerName.trim() || "Walk-in Customer",
      orderChannel: params.orderChannel,
      orderStatus: params.orderStatus,
      shippingAddress: params.shippingAddress,
      subtotal: totals.subtotal.toFixed(2),
      discountPercent: totals.discountPercent.toFixed(2),
      discountAmount: totals.discountAmount.toFixed(2),
      totalAmount: totals.totalAmount.toFixed(2),
      paymentMethod: params.paymentMethod,
      notes: params.notes,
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
        userId: params.actorUserId,
        saleId,
        movementType: "SALE",
        quantityChange: -line.quantity,
        previousQuantity: line.previousQuantity,
        newQuantity: line.newQuantity,
        reason:
          params.orderChannel === "ONLINE"
            ? `Online order ${receiptNumber}`
            : `Sale receipt ${receiptNumber}`,
      });
    }

    return saleId;
  });
}

/**
 * Processes a POS sale inside an atomic MySQL transaction with RBAC enforcement.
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

  const db = database ?? getDb();
  const createdSaleId = await executeSaleTransaction(
    {
      actorUserId: actor.id,
      customerId: null,
      customerName: input.customerName,
      orderChannel: "POS",
      orderStatus: "COMPLETED",
      shippingAddress: null,
      discountPercent: input.discountPercent,
      paymentMethod: input.paymentMethod,
      notes: input.notes?.trim() || null,
      items: input.items,
    },
    db
  );

  return getSaleById(createdSaleId, db);
}

/**
 * Places an online storefront customer order inside an atomic MySQL transaction.
 */
export async function createCustomerOrder(
  input: CustomerCheckoutInput,
  actor: AuthenticatedUser,
  database?: AppDatabase
): Promise<SaleDTO> {
  const db = database ?? getDb();
  const createdSaleId = await executeSaleTransaction(
    {
      actorUserId: actor.id,
      customerId: actor.id,
      customerName: input.customerName,
      orderChannel: "ONLINE",
      orderStatus: "PROCESSING",
      shippingAddress: input.shippingAddress.trim(),
      discountPercent: 0,
      paymentMethod: input.paymentMethod,
      notes: input.notes?.trim() || null,
      items: input.items,
    },
    db
  );

  return getSaleById(createdSaleId, db);
}

/**
 * Updates order fulfillment status (Admin Order Management).
 */
export async function updateOrderStatus(
  saleId: number,
  status: OrderStatus,
  database?: AppDatabase
): Promise<void> {
  const db = database ?? getDb();
  const existing = await db.query.sales.findFirst({
    where: eq(sales.id, saleId),
  });
  if (!existing) {
    throw new NotFoundError(`Order #${saleId} was not found.`);
  }
  await db.update(sales).set({ orderStatus: status }).where(eq(sales.id, saleId));
}

function mapSaleRow(row: {
  id: number;
  receiptNumber: string;
  cashierId: number;
  cashierName: string;
  customerId: number | null;
  customerName: string;
  orderChannel: "POS" | "ONLINE";
  orderStatus: OrderStatus;
  shippingAddress: string | null;
  subtotal: string;
  discountPercent: string;
  discountAmount: string;
  totalAmount: string;
  paymentMethod: "CASH" | "CARD" | "TRANSFER" | "MOBILE";
  notes: string | null;
  createdAt: Date;
}): SaleDTO {
  return {
    id: row.id,
    receiptNumber: row.receiptNumber,
    cashierId: row.cashierId,
    cashierName: row.cashierName,
    customerId: row.customerId ?? null,
    customerName: row.customerName,
    orderChannel: row.orderChannel,
    orderStatus: row.orderStatus,
    shippingAddress: row.shippingAddress ?? null,
    subtotal: toMoneyNumber(row.subtotal),
    discountPercent: toMoneyNumber(row.discountPercent),
    discountAmount: toMoneyNumber(row.discountAmount),
    totalAmount: toMoneyNumber(row.totalAmount),
    paymentMethod: row.paymentMethod,
    notes: row.notes ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

/**
 * Lists sales and orders with optional search, channel, payment method, and date range filtering.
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

  if (
    filters.orderChannel &&
    ["POS", "ONLINE"].includes(filters.orderChannel)
  ) {
    conditions.push(
      eq(sales.orderChannel, filters.orderChannel as "POS" | "ONLINE")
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
      customerId: sales.customerId,
      customerName: sales.customerName,
      orderChannel: sales.orderChannel,
      orderStatus: sales.orderStatus,
      shippingAddress: sales.shippingAddress,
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

  return rows.map(mapSaleRow);
}

/**
 * Lists all online orders placed by a specific customer account.
 */
export async function listCustomerOrders(
  customerId: number,
  database?: AppDatabase
): Promise<SaleDTO[]> {
  const db = database ?? getDb();
  const rows = await db
    .select({
      id: sales.id,
      receiptNumber: sales.receiptNumber,
      cashierId: sales.cashierId,
      cashierName: users.name,
      customerId: sales.customerId,
      customerName: sales.customerName,
      orderChannel: sales.orderChannel,
      orderStatus: sales.orderStatus,
      shippingAddress: sales.shippingAddress,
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
    .where(eq(sales.customerId, customerId))
    .orderBy(desc(sales.createdAt), desc(sales.id))
    .limit(100);

  return rows.map(mapSaleRow);
}

/**
 * Retrieves a complete sale or order receipt including all line items.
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
      customerId: sales.customerId,
      customerName: sales.customerName,
      orderChannel: sales.orderChannel,
      orderStatus: sales.orderStatus,
      shippingAddress: sales.shippingAddress,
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
    throw new NotFoundError(`Order / receipt #${saleId} was not found.`);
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
    ...mapSaleRow(sale),
    items,
  };
}
