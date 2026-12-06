import { desc, eq, gte, sql } from "drizzle-orm";
import { getDb, type AppDatabase } from "~/db/index.server";
import { products, sales } from "~/db/schema";
import { toMoneyNumber } from "~/lib/utils";
import type { DashboardMetrics } from "~/types/commerce";
import { getInventoryTotals, getLowStockProducts } from "./inventory.server";
import { listSales } from "./sales.server";

/**
 * Aggregates real-time KPI metrics, low-stock alerts, recent sales, and 7-day sales trends.
 */
export async function getDashboardMetrics(
  database?: AppDatabase
): Promise<DashboardMetrics> {
  const db = database ?? getDb();

  const [productAgg] = await db
    .select({
      totalProducts: sql<number>`COUNT(*)`,
    })
    .from(products)
    .where(eq(products.isActive, true));

  const [salesAgg] = await db
    .select({
      totalSales: sql<number>`COUNT(*)`,
      totalRevenue: sql<number>`COALESCE(SUM(${sales.totalAmount}), 0)`,
    })
    .from(sales);

  const inventoryTotals = await getInventoryTotals(db);
  const lowStockProducts = await getLowStockProducts(db);
  const recentSales = (await listSales({}, db)).slice(0, 8);

  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
  sevenDaysAgo.setHours(0, 0, 0, 0);

  const trendRows = await db
    .select({
      date: sql<string>`DATE_FORMAT(${sales.createdAt}, '%Y-%m-%d')`,
      salesCount: sql<number>`COUNT(*)`,
      revenue: sql<number>`COALESCE(SUM(${sales.totalAmount}), 0)`,
    })
    .from(sales)
    .where(gte(sales.createdAt, sevenDaysAgo))
    .groupBy(sql`DATE_FORMAT(${sales.createdAt}, '%Y-%m-%d')`)
    .orderBy(desc(sql`DATE_FORMAT(${sales.createdAt}, '%Y-%m-%d')`));

  return {
    totalProducts: Number(productAgg?.totalProducts ?? 0),
    totalSales: Number(salesAgg?.totalSales ?? 0),
    totalRevenue: toMoneyNumber(salesAgg?.totalRevenue ?? 0),
    totalInventoryUnits: inventoryTotals.totalUnits,
    totalInventoryValue: inventoryTotals.totalValue,
    lowStockCount: lowStockProducts.length,
    lowStockProducts: lowStockProducts.slice(0, 6),
    recentSales,
    dailySalesTrend: trendRows
      .map((row) => ({
        date: row.date,
        salesCount: Number(row.salesCount ?? 0),
        revenue: toMoneyNumber(row.revenue),
      }))
      .reverse(),
  };
}
