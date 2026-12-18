import { desc, eq, gte, sql } from "drizzle-orm";
import { getDb, type AppDatabase } from "~/db/index.server";
import { products, saleItems, sales } from "~/db/schema";
import { toMoneyNumber } from "~/lib/utils";
import type { DashboardMetrics } from "~/types/commerce";
import { getInventoryTotals } from "./inventory.server";
import { listProducts } from "./product.server";
import { listSales } from "./sales.server";

/**
 * Aggregates real-time KPI metrics, stock breakdown, monthly revenue bars,
 * low-stock alerts, recent orders, and top-selling products.
 */
export async function getDashboardMetrics(
  database?: AppDatabase
): Promise<DashboardMetrics> {
  const db = database ?? getDb();

  const [salesAgg] = await db
    .select({
      totalSales: sql<number>`COUNT(*)`,
      totalRevenue: sql<number>`COALESCE(SUM(${sales.totalAmount}), 0)`,
    })
    .from(sales);

  const [inventoryTotals, activeProducts, recentSales] = await Promise.all([
    getInventoryTotals(db),
    listProducts({}, db),
    listSales({}, db),
  ]);

  const outOfStockProducts = activeProducts.filter((p) => p.quantity === 0);
  const lowStockOnly = activeProducts.filter(
    (p) => p.quantity > 0 && p.quantity <= p.lowStockThreshold
  );
  const inStockCount = activeProducts.filter(
    (p) => p.quantity > p.lowStockThreshold
  ).length;
  const attentionProducts = activeProducts.filter(
    (p) => p.quantity <= p.lowStockThreshold
  );

  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
  sevenDaysAgo.setHours(0, 0, 0, 0);

  const twelveMonthsAgo = new Date();
  twelveMonthsAgo.setMonth(twelveMonthsAgo.getMonth() - 11);
  twelveMonthsAgo.setDate(1);
  twelveMonthsAgo.setHours(0, 0, 0, 0);

  const [dailyRows, monthlyRows, topRows] = await Promise.all([
    db
      .select({
        date: sql<string>`DATE_FORMAT(${sales.createdAt}, '%Y-%m-%d')`,
        salesCount: sql<number>`COUNT(*)`,
        revenue: sql<number>`COALESCE(SUM(${sales.totalAmount}), 0)`,
      })
      .from(sales)
      .where(gte(sales.createdAt, sevenDaysAgo))
      .groupBy(sql`DATE_FORMAT(${sales.createdAt}, '%Y-%m-%d')`)
      .orderBy(desc(sql`DATE_FORMAT(${sales.createdAt}, '%Y-%m-%d')`)),
    db
      .select({
        month: sql<string>`DATE_FORMAT(${sales.createdAt}, '%Y-%m')`,
        salesCount: sql<number>`COUNT(*)`,
        revenue: sql<number>`COALESCE(SUM(${sales.totalAmount}), 0)`,
      })
      .from(sales)
      .where(gte(sales.createdAt, twelveMonthsAgo))
      .groupBy(sql`DATE_FORMAT(${sales.createdAt}, '%Y-%m')`)
      .orderBy(sql`DATE_FORMAT(${sales.createdAt}, '%Y-%m')`),
    db
      .select({
        productId: products.id,
        name: products.name,
        sku: products.sku,
        unitsSold: sql<number>`COALESCE(SUM(${saleItems.quantity}), 0)`,
        revenue: sql<number>`COALESCE(SUM(${saleItems.lineTotal}), 0)`,
      })
      .from(saleItems)
      .innerJoin(products, eq(saleItems.productId, products.id))
      .groupBy(products.id)
      .orderBy(desc(sql`COALESCE(SUM(${saleItems.lineTotal}), 0)`))
      .limit(5),
  ]);

  return {
    totalProducts: activeProducts.length,
    totalSales: Number(salesAgg?.totalSales ?? 0),
    totalRevenue: toMoneyNumber(salesAgg?.totalRevenue ?? 0),
    totalInventoryUnits: inventoryTotals.totalUnits,
    totalInventoryValue: inventoryTotals.totalValue,
    lowStockCount: lowStockOnly.length + outOfStockProducts.length,
    inStockCount,
    outOfStockCount: outOfStockProducts.length,
    lowStockProducts: attentionProducts.slice(0, 6),
    recentSales: recentSales.slice(0, 8),
    dailySalesTrend: dailyRows
      .map((row) => ({
        date: row.date,
        salesCount: Number(row.salesCount ?? 0),
        revenue: toMoneyNumber(row.revenue),
      }))
      .reverse(),
    monthlyRevenueTrend: monthlyRows.map((row) => ({
      month: row.month,
      salesCount: Number(row.salesCount ?? 0),
      revenue: toMoneyNumber(row.revenue),
    })),
    topSellingProducts: topRows.map((row) => ({
      productId: row.productId,
      name: row.name,
      sku: row.sku,
      unitsSold: Number(row.unitsSold ?? 0),
      revenue: toMoneyNumber(row.revenue),
    })),
  };
}
