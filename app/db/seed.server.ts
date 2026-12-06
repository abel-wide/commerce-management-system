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
];

/**
 * Seeds permissions, roles, initial users, categories, and starter products idempotently.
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

  // 3. Seed Starter Users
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
  ];

  let adminUserId = 1;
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
      if (userDef.roleName === "ADMIN") {
        adminUserId = existingUser.id;
      }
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
    { name: "Electronics", description: "Computers, peripherals, and smart devices" },
    { name: "Office Supplies", description: "Stationery, ergonomic furniture, and printing" },
    { name: "Accessories", description: "Cables, adapters, cases, and storage media" },
    { name: "Beverages & Pantry", description: "Office refreshments and breakroom items" },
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

  // 5. Seed Starter Products
  const starterProducts = [
    {
      sku: "ELC-1001",
      name: "ProBook 14 Laptop",
      description: "14-inch business ultrabook with 16GB RAM and 512GB NVMe SSD",
      categoryName: "Electronics",
      purchasePrice: "680.00",
      sellingPrice: "899.00",
      quantity: 18,
      lowStockThreshold: 5,
      imageUrl: "https://images.unsplash.com/photo-1496181133206-80ce9b88a853?w=400&q=80",
    },
    {
      sku: "ELC-1002",
      name: "UltraSharp 27 Monitor",
      description: "27-inch QHD IPS display with USB-C hub",
      categoryName: "Electronics",
      purchasePrice: "240.00",
      sellingPrice: "349.00",
      quantity: 7,
      lowStockThreshold: 8,
      imageUrl: "https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?w=400&q=80",
    },
    {
      sku: "ACC-2001",
      name: "Mechanical Wireless Keyboard",
      description: "Hot-swappable tactile switches with dual Bluetooth and 2.4GHz wireless",
      categoryName: "Accessories",
      purchasePrice: "42.00",
      sellingPrice: "79.00",
      quantity: 34,
      lowStockThreshold: 10,
      imageUrl: "https://images.unsplash.com/photo-1587829741301-dc798b83add3?w=400&q=80",
    },
    {
      sku: "ACC-2002",
      name: "USB-C Multiport Dock",
      description: "8-in-1 aluminum docking station with 100W PD and 4K HDMI",
      categoryName: "Accessories",
      purchasePrice: "26.00",
      sellingPrice: "54.00",
      quantity: 4,
      lowStockThreshold: 10,
      imageUrl: "https://images.unsplash.com/photo-1625842268584-8f3296236761?w=400&q=80",
    },
    {
      sku: "OFF-3001",
      name: "Ergonomic Mesh Office Chair",
      description: "Adjustable lumbar support with breathable mesh backrest",
      categoryName: "Office Supplies",
      purchasePrice: "135.00",
      sellingPrice: "229.00",
      quantity: 12,
      lowStockThreshold: 5,
      imageUrl: "https://images.unsplash.com/photo-1580480055273-228ff5388ef8?w=400&q=80",
    },
    {
      sku: "OFF-3002",
      name: "A4 Premium Copy Paper (Case)",
      description: "5 reams of 80gsm high-bright printer paper",
      categoryName: "Office Supplies",
      purchasePrice: "18.00",
      sellingPrice: "32.00",
      quantity: 45,
      lowStockThreshold: 15,
      imageUrl: "https://images.unsplash.com/photo-1568667256549-094345857637?w=400&q=80",
    },
  ];

  for (const prod of starterProducts) {
    const existingProd = await db.query.products.findFirst({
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

      const created = await db.query.products.findFirst({
        where: eq(products.sku, prod.sku),
      });
      if (created) {
        await db.insert(inventoryMovements).values({
          productId: created.id,
          userId: adminUserId,
          movementType: "IN",
          quantityChange: prod.quantity,
          previousQuantity: 0,
          newQuantity: prod.quantity,
          reason: "Initial catalog seed stock",
        });
      }
    }
  }
}
