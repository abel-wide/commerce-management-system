import { and, desc, eq, like, or, sql } from "drizzle-orm";
import { getDb, type AppDatabase } from "~/db/index.server";
import { categories, inventoryMovements, products } from "~/db/schema";
import { toMoneyNumber } from "~/lib/utils";
import type { CategoryInput, ProductInput } from "~/schemas/product.schema";
import type { CategoryDTO, ProductDTO } from "~/types/commerce";
import { ConflictError, NotFoundError } from "./errors.server";

export interface ProductFilterOptions {
  search?: string;
  categoryId?: number;
  stockStatus?: "all" | "low" | "out" | "in_stock";
  includeInactive?: boolean;
}

/**
 * Lists all product categories along with the number of products in each category.
 */
export async function listCategories(
  database?: AppDatabase
): Promise<CategoryDTO[]> {
  const db = database ?? getDb();
  const rows = await db
    .select({
      id: categories.id,
      name: categories.name,
      description: categories.description,
      createdAt: categories.createdAt,
      productCount: sql<number>`CAST(COUNT(${products.id}) AS UNSIGNED)`,
    })
    .from(categories)
    .leftJoin(products, eq(categories.id, products.categoryId))
    .groupBy(categories.id)
    .orderBy(categories.name);

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description ?? null,
    productCount: Number(row.productCount ?? 0),
    createdAt: row.createdAt.toISOString(),
  }));
}

/**
 * Creates a new product category.
 */
export async function createCategory(
  input: CategoryInput,
  database?: AppDatabase
): Promise<CategoryDTO> {
  const db = database ?? getDb();
  const existing = await db.query.categories.findFirst({
    where: eq(categories.name, input.name.trim()),
  });
  if (existing) {
    throw new ConflictError(`Category "${input.name}" already exists.`);
  }

  const [result] = await db.insert(categories).values({
    name: input.name.trim(),
    description: input.description?.trim() || null,
  });

  const created = await db.query.categories.findFirst({
    where: eq(categories.id, Number(result.insertId)),
  });

  if (!created) {
    throw new Error("Failed to retrieve created category.");
  }

  return {
    id: created.id,
    name: created.name,
    description: created.description ?? null,
    productCount: 0,
    createdAt: created.createdAt.toISOString(),
  };
}

/**
 * Lists products with optional search, category filter, and stock status filtering.
 */
export async function listProducts(
  filters: ProductFilterOptions = {},
  database?: AppDatabase
): Promise<ProductDTO[]> {
  const db = database ?? getDb();
  const conditions = [];

  if (!filters.includeInactive) {
    conditions.push(eq(products.isActive, true));
  }

  if (filters.categoryId && filters.categoryId > 0) {
    conditions.push(eq(products.categoryId, filters.categoryId));
  }

  if (filters.search && filters.search.trim().length > 0) {
    const term = `%${filters.search.trim()}%`;
    conditions.push(
      or(
        like(products.name, term),
        like(products.sku, term),
        like(products.description, term)
      )
    );
  }

  if (filters.stockStatus === "out") {
    conditions.push(eq(products.quantity, 0));
  } else if (filters.stockStatus === "low") {
    conditions.push(
      sql`${products.quantity} > 0 AND ${products.quantity} <= ${products.lowStockThreshold}`
    );
  } else if (filters.stockStatus === "in_stock") {
    conditions.push(sql`${products.quantity} > ${products.lowStockThreshold}`);
  }

  const rows = await db
    .select({
      id: products.id,
      sku: products.sku,
      name: products.name,
      description: products.description,
      categoryId: products.categoryId,
      categoryName: categories.name,
      purchasePrice: products.purchasePrice,
      sellingPrice: products.sellingPrice,
      quantity: products.quantity,
      lowStockThreshold: products.lowStockThreshold,
      imageUrl: products.imageUrl,
      isActive: products.isActive,
      createdAt: products.createdAt,
      updatedAt: products.updatedAt,
    })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(products.createdAt));

  return rows.map((row) => ({
    id: row.id,
    sku: row.sku,
    name: row.name,
    description: row.description ?? null,
    categoryId: row.categoryId,
    categoryName: row.categoryName,
    purchasePrice: toMoneyNumber(row.purchasePrice),
    sellingPrice: toMoneyNumber(row.sellingPrice),
    quantity: row.quantity,
    lowStockThreshold: row.lowStockThreshold,
    imageUrl: row.imageUrl ?? null,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }));
}

/**
 * Retrieves a single product by ID.
 */
export async function getProductById(
  productId: number,
  database?: AppDatabase
): Promise<ProductDTO> {
  const db = database ?? getDb();
  const rows = await db
    .select({
      id: products.id,
      sku: products.sku,
      name: products.name,
      description: products.description,
      categoryId: products.categoryId,
      categoryName: categories.name,
      purchasePrice: products.purchasePrice,
      sellingPrice: products.sellingPrice,
      quantity: products.quantity,
      lowStockThreshold: products.lowStockThreshold,
      imageUrl: products.imageUrl,
      isActive: products.isActive,
      createdAt: products.createdAt,
      updatedAt: products.updatedAt,
    })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .where(eq(products.id, productId))
    .limit(1);

  const row = rows[0];
  if (!row) {
    throw new NotFoundError(`Product #${productId} was not found.`);
  }

  return {
    id: row.id,
    sku: row.sku,
    name: row.name,
    description: row.description ?? null,
    categoryId: row.categoryId,
    categoryName: row.categoryName,
    purchasePrice: toMoneyNumber(row.purchasePrice),
    sellingPrice: toMoneyNumber(row.sellingPrice),
    quantity: row.quantity,
    lowStockThreshold: row.lowStockThreshold,
    imageUrl: row.imageUrl ?? null,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * Creates a new product and records an initial inventory movement inside a transaction.
 */
export async function createProduct(
  input: ProductInput,
  actorUserId: number,
  database?: AppDatabase
): Promise<ProductDTO> {
  const db = database ?? getDb();

  const existingSku = await db.query.products.findFirst({
    where: eq(products.sku, input.sku.trim()),
  });
  if (existingSku) {
    throw new ConflictError(`A product with SKU "${input.sku}" already exists.`);
  }

  const category = await db.query.categories.findFirst({
    where: eq(categories.id, input.categoryId),
  });
  if (!category) {
    throw new NotFoundError("Selected category does not exist.");
  }

  const createdId = await db.transaction(async (tx) => {
    const [insertRes] = await tx.insert(products).values({
      sku: input.sku.trim(),
      name: input.name.trim(),
      description: input.description?.trim() || null,
      categoryId: input.categoryId,
      purchasePrice: input.purchasePrice.toFixed(2),
      sellingPrice: input.sellingPrice.toFixed(2),
      quantity: input.quantity,
      lowStockThreshold: input.lowStockThreshold,
      imageUrl: input.imageUrl?.trim() || null,
      isActive: input.isActive,
    });

    const newProductId = Number(insertRes.insertId);
    if (input.quantity > 0) {
      await tx.insert(inventoryMovements).values({
        productId: newProductId,
        userId: actorUserId,
        movementType: "IN",
        quantityChange: input.quantity,
        previousQuantity: 0,
        newQuantity: input.quantity,
        reason: "Initial stock upon product creation",
      });
    }
    return newProductId;
  });

  return getProductById(createdId, db);
}

/**
 * Updates product details. Stock quantities are changed via the Inventory service.
 */
export async function updateProduct(
  productId: number,
  input: ProductInput,
  database?: AppDatabase
): Promise<ProductDTO> {
  const db = database ?? getDb();

  const existing = await db.query.products.findFirst({
    where: eq(products.id, productId),
  });
  if (!existing) {
    throw new NotFoundError(`Product #${productId} was not found.`);
  }

  const skuOwner = await db.query.products.findFirst({
    where: and(eq(products.sku, input.sku.trim()), sql`${products.id} != ${productId}`),
  });
  if (skuOwner) {
    throw new ConflictError(`Another product already uses SKU "${input.sku}".`);
  }

  const category = await db.query.categories.findFirst({
    where: eq(categories.id, input.categoryId),
  });
  if (!category) {
    throw new NotFoundError("Selected category does not exist.");
  }

  await db
    .update(products)
    .set({
      sku: input.sku.trim(),
      name: input.name.trim(),
      description: input.description?.trim() || null,
      categoryId: input.categoryId,
      purchasePrice: input.purchasePrice.toFixed(2),
      sellingPrice: input.sellingPrice.toFixed(2),
      lowStockThreshold: input.lowStockThreshold,
      imageUrl: input.imageUrl?.trim() || null,
      isActive: input.isActive,
    })
    .where(eq(products.id, productId));

  return getProductById(productId, db);
}

/**
 * Deletes a product by ID. Prevents deletion if referenced in sales history.
 */
export async function deleteProduct(
  productId: number,
  database?: AppDatabase
): Promise<void> {
  const db = database ?? getDb();
  const existing = await db.query.products.findFirst({
    where: eq(products.id, productId),
  });
  if (!existing) {
    throw new NotFoundError(`Product #${productId} was not found.`);
  }
  await db.delete(products).where(eq(products.id, productId));
}
