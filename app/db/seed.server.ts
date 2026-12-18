import bcrypt from "bcrypt";
import { eq } from "drizzle-orm";
import { getDb, type AppDatabase } from "./index.server";
import {
  categories,
  inventoryMovements,
  permissions,
  products,
  rolePermissions,
  roles,
  saleItems,
  sales,
  userRoles,
  users,
} from "./schema";
import type { PermissionCode } from "~/types/commerce";

interface SeedPermissionDef {
  code: PermissionCode;
  module: string;
  description: string;
}

const DEFAULT_PERMISSIONS: SeedPermissionDef[] = [
  { code: "dashboard:view", module: "Dashboard", description: "View business dashboard metrics" },
  { code: "products:read", module: "Products", description: "View products and categories" },
  { code: "products:write", module: "Products", description: "Create and edit products and categories" },
  { code: "products:delete", module: "Products", description: "Delete products" },
  { code: "inventory:read", module: "Inventory", description: "View inventory levels and movements" },
  { code: "inventory:adjust", module: "Inventory", description: "Adjust stock quantities and record movements" },
  { code: "sales:read", module: "Sales", description: "View sales history and receipts" },
  { code: "sales:create", module: "Sales", description: "Create new sales transactions" },
  { code: "sales:discount", module: "Sales", description: "Apply discounts during sales" },
  { code: "users:read", module: "Users", description: "View user accounts and roles" },
  { code: "users:manage", module: "Users", description: "Create, update, and delete users" },
  { code: "roles:manage", module: "Users", description: "Manage roles and permission assignments" },
  { code: "reports:view", module: "Reports", description: "Access sales, inventory, and revenue analytics" },
];

const ROLE_DEFINITIONS: Array<{
  name: string;
  description: string;
  permissions: PermissionCode[];
}> = [
  {
    name: "ADMIN",
    description: "Full administrative access across all modules and settings",
    permissions: DEFAULT_PERMISSIONS.map((p) => p.code),
  },
  {
    name: "MANAGER",
    description: "Manage products, inventory, sales with discounts, and view reports",
    permissions: [
      "dashboard:view",
      "products:read",
      "products:write",
      "inventory:read",
      "inventory:adjust",
      "sales:read",
      "sales:create",
      "sales:discount",
      "users:read",
      "reports:view",
    ],
  },
  {
    name: "CASHIER",
    description: "Process sales, view products, and print receipts",
    permissions: [
      "dashboard:view",
      "products:read",
      "inventory:read",
      "sales:read",
      "sales:create",
    ],
  },
  {
    name: "INVENTORY_CLERK",
    description: "Monitor and adjust stock levels and catalog items",
    permissions: [
      "dashboard:view",
      "products:read",
      "products:write",
      "inventory:read",
      "inventory:adjust",
    ],
  },
  {
    name: "CUSTOMER",
    description: "Storefront shopper with access to cart, checkout, and order history",
    permissions: [],
  },
];

/**
 * Seeds permissions, roles, starter staff & customer users, categories, products, and sample orders idempotently.
 */
export async function seedDatabase(database?: AppDatabase): Promise<void> {
  const db = database ?? getDb();

  // 1. Seed Permissions
  for (const perm of DEFAULT_PERMISSIONS) {
    const existing = await db.query.permissions.findFirst({
      where: eq(permissions.code, perm.code),
    });
    if (!existing) {
      await db.insert(permissions).values(perm);
    }
  }

  const allPerms = await db.select().from(permissions);
  const permByCode = new Map(allPerms.map((p) => [p.code, p.id]));

  // 2. Seed Roles & Role-Permissions
  const roleIdByName = new Map<string, number>();
  for (const roleDef of ROLE_DEFINITIONS) {
    let existingRole = await db.query.roles.findFirst({
      where: eq(roles.name, roleDef.name),
    });
    if (!existingRole) {
      await db.insert(roles).values({
        name: roleDef.name,
        description: roleDef.description,
      });
      existingRole = await db.query.roles.findFirst({
        where: eq(roles.name, roleDef.name),
      });
    }
    if (!existingRole) {
      continue;
    }
    roleIdByName.set(roleDef.name, existingRole.id);

    const existingLinks = await db
      .select()
      .from(rolePermissions)
      .where(eq(rolePermissions.roleId, existingRole.id));
    const existingPermIds = new Set(existingLinks.map((l) => l.permissionId));

    for (const code of roleDef.permissions) {
      const permId = permByCode.get(code);
      if (permId && !existingPermIds.has(permId)) {
        await db.insert(rolePermissions).values({
          roleId: existingRole.id,
          permissionId: permId,
        });
      }
    }
  }

  // 3. Seed Starter Users (Staff + Sample Customer)
  const starterUsers = [
    {
      name: "System Administrator",
      email: "admin@commerce.local",
      password: "Admin@1234",
      roleName: "ADMIN",
    },
    {
      name: "Operations Manager",
      email: "manager@commerce.local",
      password: "Manager@1234",
      roleName: "MANAGER",
    },
    {
      name: "Front Desk Cashier",
      email: "cashier@commerce.local",
      password: "Cashier@1234",
      roleName: "CASHIER",
    },
    {
      name: "Dawit Bekele",
      email: "customer@commerce.local",
      password: "Customer@1234",
      roleName: "CUSTOMER",
    },
  ];

  let adminUserId = 1;
  let customerUserId = 4;
  for (const userDef of starterUsers) {
    let existingUser = await db.query.users.findFirst({
      where: eq(users.email, userDef.email),
    });
    if (!existingUser) {
      const passwordHash = await bcrypt.hash(userDef.password, 12);
      await db.insert(users).values({
        name: userDef.name,
        email: userDef.email,
        passwordHash,
        isActive: true,
      });
      existingUser = await db.query.users.findFirst({
        where: eq(users.email, userDef.email),
      });
    }
    if (existingUser) {
      if (userDef.roleName === "ADMIN") adminUserId = existingUser.id;
      if (userDef.roleName === "CUSTOMER") customerUserId = existingUser.id;

      const roleId = roleIdByName.get(userDef.roleName);
      if (roleId) {
        const userRoleLinks = await db
          .select()
          .from(userRoles)
          .where(eq(userRoles.userId, existingUser.id));
        const hasRole = userRoleLinks.some((ur) => ur.roleId === roleId);
        if (!hasRole) {
          await db.insert(userRoles).values({
            userId: existingUser.id,
            roleId,
          });
        }
      }
    }
  }

  // 4. Seed Categories
  const starterCategories = [
    { name: "Electronics", description: "Audio, smartwatches, tablets, and laptops" },
    { name: "Footwear & Fashion", description: "Sneakers, outerwear, and everyday bags" },
    { name: "Accessories", description: "Keyboards, docks, lamps, and tech essentials" },
    { name: "Office & Home", description: "Ergonomic chairs, home speakers, and workspace gear" },
  ];

  const categoryIdByName = new Map<string, number>();
  for (const cat of starterCategories) {
    let existingCat = await db.query.categories.findFirst({
      where: eq(categories.name, cat.name),
    });
    if (!existingCat) {
      await db.insert(categories).values(cat);
      existingCat = await db.query.categories.findFirst({
        where: eq(categories.name, cat.name),
      });
    }
    if (existingCat) {
      categoryIdByName.set(cat.name, existingCat.id);
    }
  }

  // 5. Seed Starter Products with rich example photography
  const starterProducts = [
    {
      sku: "FTW-1001",
      name: "Air Max 2090 Runner",
      description:
        "Lightweight breathable mesh sneaker with responsive air cushioning for everyday movement and training.",
      categoryName: "Footwear & Fashion",
      purchasePrice: "78.00",
      sellingPrice: "129.99",
      quantity: 22,
      lowStockThreshold: 6,
      imageUrl:
        "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=800&q=80",
    },
    {
      sku: "ELC-1001",
      name: "Studio Wireless Headphones",
      description:
        "Active noise-canceling over-ear headphones with 40-hour battery life and spatial audio clarity.",
      categoryName: "Electronics",
      purchasePrice: "115.00",
      sellingPrice: "199.99",
      quantity: 14,
      lowStockThreshold: 8,
      imageUrl:
        "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=800&q=80",
    },
    {
      sku: "ELC-1002",
      name: "Series S Smart Watch",
      description:
        "AMOLED fitness and health companion with heart-rate tracking, GPS, and 7-day battery endurance.",
      categoryName: "Electronics",
      purchasePrice: "185.00",
      sellingPrice: "299.99",
      quantity: 9,
      lowStockThreshold: 10,
      imageUrl:
        "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=800&q=80",
    },
    {
      sku: "FTW-1002",
      name: "Heritage Leather Backpack",
      description:
        "Hand-crafted commuter backpack with padded 16-inch laptop sleeve and weather-resistant canvas.",
      categoryName: "Footwear & Fashion",
      purchasePrice: "82.00",
      sellingPrice: "149.99",
      quantity: 16,
      lowStockThreshold: 5,
      imageUrl:
        "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=800&q=80",
    },
    {
      sku: "ELC-1003",
      name: "ProBook 14 Ultrabook",
      description:
        "14-inch aluminum business laptop powered by 16GB RAM and 512GB NVMe SSD storage.",
      categoryName: "Electronics",
      purchasePrice: "680.00",
      sellingPrice: "899.00",
      quantity: 11,
      lowStockThreshold: 5,
      imageUrl:
        "https://images.unsplash.com/photo-1496181133206-80ce9b88a853?w=800&q=80",
    },
    {
      sku: "ACC-2001",
      name: "Mechanical Wireless Keyboard",
      description:
        "Hot-swappable tactile mechanical keyboard with dual Bluetooth 5.1 and low-latency 2.4GHz wireless.",
      categoryName: "Accessories",
      purchasePrice: "42.00",
      sellingPrice: "79.00",
      quantity: 34,
      lowStockThreshold: 10,
      imageUrl:
        "https://images.unsplash.com/photo-1587829741301-dc798b83add3?w=800&q=80",
    },
    {
      sku: "ACC-2002",
      name: "Portable Bluetooth Speaker",
      description:
        "IP67 waterproof portable stereo speaker with deep bass drivers for indoor and outdoor gatherings.",
      categoryName: "Accessories",
      purchasePrice: "48.00",
      sellingPrice: "89.99",
      quantity: 5,
      lowStockThreshold: 10,
      imageUrl:
        "https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?w=800&q=80",
    },
    {
      sku: "OFF-3001",
      name: "Minimalist Studio Desk Lamp",
      description:
        "Matte aluminum architect desk lamp with stepless dimming and eye-care warm/cool lighting.",
      categoryName: "Office & Home",
      purchasePrice: "35.00",
      sellingPrice: "64.00",
      quantity: 19,
      lowStockThreshold: 6,
      imageUrl:
        "https://images.unsplash.com/photo-1507473885765-e6ed057f782c?w=800&q=80",
    },
    {
      sku: "OFF-3002",
      name: "Ergonomic Mesh Office Chair",
      description:
        "Breathable lumbar-support workstation chair with 4D armrests and smooth tilt lock.",
      categoryName: "Office & Home",
      purchasePrice: "135.00",
      sellingPrice: "229.00",
      quantity: 12,
      lowStockThreshold: 5,
      imageUrl:
        "https://images.unsplash.com/photo-1580480055273-228ff5388ef8?w=800&q=80",
    },
  ];

  const seededProducts: Array<{ id: number; name: string; sellingPrice: number; quantity: number }> = [];
  for (const prod of starterProducts) {
    let existingProd = await db.query.products.findFirst({
      where: eq(products.sku, prod.sku),
    });
    const categoryId = categoryIdByName.get(prod.categoryName);
    if (!existingProd && categoryId) {
      await db.insert(products).values({
        sku: prod.sku,
        name: prod.name,
        description: prod.description,
        categoryId,
        purchasePrice: prod.purchasePrice,
        sellingPrice: prod.sellingPrice,
        quantity: prod.quantity,
        lowStockThreshold: prod.lowStockThreshold,
        imageUrl: prod.imageUrl,
        isActive: true,
      });

      existingProd = await db.query.products.findFirst({
        where: eq(products.sku, prod.sku),
      });
      if (existingProd) {
        await db.insert(inventoryMovements).values({
          productId: existingProd.id,
          userId: adminUserId,
          movementType: "IN",
          quantityChange: prod.quantity,
          previousQuantity: 0,
          newQuantity: prod.quantity,
          reason: "Initial catalog seed stock",
        });
      }
    }
    if (existingProd) {
      seededProducts.push({
        id: existingProd.id,
        name: existingProd.name,
        sellingPrice: Number(existingProd.sellingPrice),
        quantity: existingProd.quantity,
      });
    }
  }

  // 6. Seed Sample Transactions (so Admin Dashboard charts & Recent Orders look vibrant immediately)
  const existingSales = await db.select().from(sales).limit(1);
  if (existingSales.length === 0 && seededProducts.length >= 2) {
    const first = seededProducts[0]!;
    const second = seededProducts[1]!;

    const sampleOrders = [
      {
        receiptNumber: "REC-20261205-100101",
        cashierId: adminUserId,
        customerId: customerUserId,
        customerName: "Dawit Bekele",
        orderChannel: "ONLINE" as const,
        orderStatus: "COMPLETED" as const,
        shippingAddress: "Bole Medhanialem, Addis Ababa",
        paymentMethod: "CARD" as const,
        product: first,
        qty: 2,
      },
      {
        receiptNumber: "REC-20261206-100102",
        cashierId: adminUserId,
        customerId: null,
        customerName: "Walk-in Customer",
        orderChannel: "POS" as const,
        orderStatus: "COMPLETED" as const,
        shippingAddress: null,
        paymentMethod: "CASH" as const,
        product: second,
        qty: 1,
      },
    ];

    for (const order of sampleOrders) {
      const subtotal = Math.round(order.product.sellingPrice * order.qty * 100) / 100;
      const [saleRes] = await db.insert(sales).values({
        receiptNumber: order.receiptNumber,
        cashierId: order.cashierId,
        customerId: order.customerId,
        customerName: order.customerName,
        orderChannel: order.orderChannel,
        orderStatus: order.orderStatus,
        shippingAddress: order.shippingAddress,
        subtotal: subtotal.toFixed(2),
        discountPercent: "0.00",
        discountAmount: "0.00",
        totalAmount: subtotal.toFixed(2),
        paymentMethod: order.paymentMethod,
        notes: "Seeded sample order",
      });

      const saleId = Number(saleRes.insertId);
      await db.insert(saleItems).values({
        saleId,
        productId: order.product.id,
        productNameSnapshot: order.product.name,
        quantity: order.qty,
        unitPrice: order.product.sellingPrice.toFixed(2),
        lineTotal: subtotal.toFixed(2),
      });
    }
  }
}
