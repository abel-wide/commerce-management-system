import { relations } from "drizzle-orm";
import {
  boolean,
  decimal,
  index,
  int,
  mysqlEnum,
  mysqlTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

/**
 * 1. Users Table
 * Stores administrators, staff, and registered storefront customers with bcrypt password hashes.
 */
export const users = mysqlTable(
  "users",
  {
    id: int("id").autoincrement().primaryKey(),
    name: varchar("name", { length: 120 }).notNull(),
    email: varchar("email", { length: 180 }).notNull(),
    passwordHash: varchar("password_hash", { length: 255 }).notNull(),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
  },
  (table) => [uniqueIndex("uq_users_email").on(table.email)]
);

/**
 * 2. Roles Table
 */
export const roles = mysqlTable(
  "roles",
  {
    id: int("id").autoincrement().primaryKey(),
    name: varchar("name", { length: 60 }).notNull(),
    description: varchar("description", { length: 255 }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [uniqueIndex("uq_roles_name").on(table.name)]
);

/**
 * 3. Permissions Table
 */
export const permissions = mysqlTable(
  "permissions",
  {
    id: int("id").autoincrement().primaryKey(),
    code: varchar("code", { length: 80 }).notNull(),
    module: varchar("module", { length: 60 }).notNull(),
    description: varchar("description", { length: 255 }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [uniqueIndex("uq_permissions_code").on(table.code)]
);

/**
 * 4. Role-Permissions Junction Table
 */
export const rolePermissions = mysqlTable(
  "role_permissions",
  {
    roleId: int("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "cascade" }),
    permissionId: int("permission_id")
      .notNull()
      .references(() => permissions.id, { onDelete: "cascade" }),
  },
  (table) => [primaryKey({ columns: [table.roleId, table.permissionId] })]
);

/**
 * 5. User-Roles Junction Table
 */
export const userRoles = mysqlTable(
  "user_roles",
  {
    userId: int("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    roleId: int("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "cascade" }),
  },
  (table) => [primaryKey({ columns: [table.userId, table.roleId] })]
);

/**
 * 6. Categories Table
 */
export const categories = mysqlTable(
  "categories",
  {
    id: int("id").autoincrement().primaryKey(),
    name: varchar("name", { length: 100 }).notNull(),
    description: varchar("description", { length: 255 }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [uniqueIndex("uq_categories_name").on(table.name)]
);

/**
 * 7. Products Table
 */
export const products = mysqlTable(
  "products",
  {
    id: int("id").autoincrement().primaryKey(),
    sku: varchar("sku", { length: 64 }).notNull(),
    name: varchar("name", { length: 160 }).notNull(),
    description: text("description"),
    categoryId: int("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "restrict" }),
    purchasePrice: decimal("purchase_price", {
      precision: 12,
      scale: 2,
    }).notNull(),
    sellingPrice: decimal("selling_price", {
      precision: 12,
      scale: 2,
    }).notNull(),
    quantity: int("quantity").notNull().default(0),
    lowStockThreshold: int("low_stock_threshold").notNull().default(10),
    imageUrl: varchar("image_url", { length: 500 }),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
  },
  (table) => [
    uniqueIndex("uq_products_sku").on(table.sku),
    index("idx_products_category").on(table.categoryId),
    index("idx_products_name").on(table.name),
    index("idx_products_quantity").on(table.quantity),
  ]
);

/**
 * 8. Sales & Online Orders Table
 */
export const sales = mysqlTable(
  "sales",
  {
    id: int("id").autoincrement().primaryKey(),
    receiptNumber: varchar("receipt_number", { length: 64 }).notNull(),
    cashierId: int("cashier_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    customerId: int("customer_id").references(() => users.id, {
      onDelete: "set null",
    }),
    customerName: varchar("customer_name", { length: 120 })
      .notNull()
      .default("Walk-in Customer"),
    orderChannel: mysqlEnum("order_channel", ["POS", "ONLINE"])
      .notNull()
      .default("POS"),
    orderStatus: mysqlEnum("order_status", [
      "COMPLETED",
      "PENDING",
      "PROCESSING",
      "SHIPPED",
    ])
      .notNull()
      .default("COMPLETED"),
    shippingAddress: varchar("shipping_address", { length: 255 }),
    subtotal: decimal("subtotal", { precision: 12, scale: 2 }).notNull(),
    discountPercent: decimal("discount_percent", { precision: 5, scale: 2 })
      .notNull()
      .default("0.00"),
    discountAmount: decimal("discount_amount", { precision: 12, scale: 2 })
      .notNull()
      .default("0.00"),
    totalAmount: decimal("total_amount", { precision: 12, scale: 2 }).notNull(),
    paymentMethod: mysqlEnum("payment_method", [
      "CASH",
      "CARD",
      "TRANSFER",
      "MOBILE",
    ])
      .notNull()
      .default("CASH"),
    notes: varchar("notes", { length: 255 }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_sales_receipt_number").on(table.receiptNumber),
    index("idx_sales_cashier").on(table.cashierId),
    index("idx_sales_customer").on(table.customerId),
    index("idx_sales_created_at").on(table.createdAt),
  ]
);

/**
 * 9. Sale Items Table
 */
export const saleItems = mysqlTable(
  "sale_items",
  {
    id: int("id").autoincrement().primaryKey(),
    saleId: int("sale_id")
      .notNull()
      .references(() => sales.id, { onDelete: "cascade" }),
    productId: int("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    productNameSnapshot: varchar("product_name_snapshot", {
      length: 160,
    }).notNull(),
    quantity: int("quantity").notNull(),
    unitPrice: decimal("unit_price", { precision: 12, scale: 2 }).notNull(),
    lineTotal: decimal("line_total", { precision: 12, scale: 2 }).notNull(),
  },
  (table) => [
    index("idx_sale_items_sale").on(table.saleId),
    index("idx_sale_items_product").on(table.productId),
  ]
);

/**
 * 10. Inventory Movements Table
 */
export const inventoryMovements = mysqlTable(
  "inventory_movements",
  {
    id: int("id").autoincrement().primaryKey(),
    productId: int("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    userId: int("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    saleId: int("sale_id").references(() => sales.id, { onDelete: "set null" }),
    movementType: mysqlEnum("movement_type", [
      "IN",
      "OUT",
      "ADJUSTMENT",
      "SALE",
    ]).notNull(),
    quantityChange: int("quantity_change").notNull(),
    previousQuantity: int("previous_quantity").notNull(),
    newQuantity: int("new_quantity").notNull(),
    reason: varchar("reason", { length: 255 }).notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    index("idx_movements_product").on(table.productId),
    index("idx_movements_created_at").on(table.createdAt),
    index("idx_movements_type").on(table.movementType),
  ]
);

/**
 * Drizzle ORM Relations
 */
export const usersRelations = relations(users, ({ many }) => ({
  userRoles: many(userRoles),
  sales: many(sales),
  inventoryMovements: many(inventoryMovements),
}));

export const rolesRelations = relations(roles, ({ many }) => ({
  userRoles: many(userRoles),
  rolePermissions: many(rolePermissions),
}));

export const permissionsRelations = relations(permissions, ({ many }) => ({
  rolePermissions: many(rolePermissions),
}));

export const userRolesRelations = relations(userRoles, ({ one }) => ({
  user: one(users, { fields: [userRoles.userId], references: [users.id] }),
  role: one(roles, { fields: [userRoles.roleId], references: [roles.id] }),
}));

export const rolePermissionsRelations = relations(
  rolePermissions,
  ({ one }) => ({
    role: one(roles, {
      fields: [rolePermissions.roleId],
      references: [roles.id],
    }),
    permission: one(permissions, {
      fields: [rolePermissions.permissionId],
      references: [permissions.id],
    }),
  })
);

export const categoriesRelations = relations(categories, ({ many }) => ({
  products: many(products),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  category: one(categories, {
    fields: [products.categoryId],
    references: [categories.id],
  }),
  saleItems: many(saleItems),
  inventoryMovements: many(inventoryMovements),
}));

export const salesRelations = relations(sales, ({ one, many }) => ({
  cashier: one(users, {
    fields: [sales.cashierId],
    references: [users.id],
  }),
  items: many(saleItems),
  inventoryMovements: many(inventoryMovements),
}));

export const saleItemsRelations = relations(saleItems, ({ one }) => ({
  sale: one(sales, { fields: [saleItems.saleId], references: [sales.id] }),
  product: one(products, {
    fields: [saleItems.productId],
    references: [products.id],
  }),
}));

export const inventoryMovementsRelations = relations(
  inventoryMovements,
  ({ one }) => ({
    product: one(products, {
      fields: [inventoryMovements.productId],
      references: [products.id],
    }),
    user: one(users, {
      fields: [inventoryMovements.userId],
      references: [users.id],
    }),
    sale: one(sales, {
      fields: [inventoryMovements.saleId],
      references: [sales.id],
    }),
  })
);
