import { desc, eq, gte, sql } from "drizzle-orm";
import { getDb, type AppDatabase } from "~/db/index.server";
import { categories, products, saleItems, sales } from "~/db/schema";
import { toMoneyNumber } from "~/lib/utils";
import type {
  InventoryReportSummary,
  ProductPerformanceRow,
  SalesPeriodRow,
} from "~/types/commerce";
import { listProducts } from "./product.server";

export interface ReportsBundle {
  dailySales: SalesPeriodRow[];
  weeklySales: SalesPeriodRow[];
  monthlySales: SalesPeriodRow[];
  productPerformance: ProductPerformanceRow[];
  inventoryReport: InventoryReportSummary;
  revenueSummary: {
    totalRevenue: number;
    totalDiscounts: number;
    grossSalesCount: number;
    averageOrderValue: number;
  };
}

/**
 * Builds comprehensive business analytics across sales periods, product profitability, and inventory valuation.
 */
export async function getReportsBundle(
  database?: AppDatabase
): Promise<ReportsBundle> {
  const db = database ?? getDb();

  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const twelveWeeksAgo = new Date();
  twelveWeeksAgo.setDate(twelveWeeksAgo.getDate() - 84);

  const twelveMonthsAgo = new Date();
  twelveMonthsAgo.setMonth(twelveMonthsAgo.getMonth() - 12);

  const dailyRows = await db
    .select({
      period: sql<string>`DATE_FORMAT(${sales.createdAt}, '%Y-%m-%d')`,
      salesCount: sql<number>`COUNT(*)`,
      subtotal: sql<number>`COALESCE(SUM(${sales.subtotal}), 0)`,
      discountAmount: sql<number>`COALESCE(SUM(${sales.discountAmount}), 0)`,
      revenue: sql<number>`COALESCE(SUM(${sales.totalAmount}), 0)`,
    })
    .from(sales)
    .where(gte(sales.createdAt, thirtyDaysAgo))
    .groupBy(sql`DATE_FORMAT(${sales.createdAt}, '%Y-%m-%d')`)
    .orderBy(desc(sql`DATE_FORMAT(${sales.createdAt}, '%Y-%m-%d')`));

  const weeklyRows = await db
    .select({
      period: sql<string>`DATE_FORMAT(${sales.createdAt}, '%x-W%v')`,
      salesCount: sql<number>`COUNT(*)`,
      subtotal: sql<number>`COALESCE(SUM(${sales.subtotal}), 0)`,
      discountAmount: sql<number>`COALESCE(SUM(${sales.discountAmount}), 0)`,
      revenue: sql<number>`COALESCE(SUM(${sales.totalAmount}), 0)`,
    })
    .from(sales)
    .where(gte(sales.createdAt, twelveWeeksAgo))
    .groupBy(sql`DATE_FORMAT(${sales.createdAt}, '%x-W%v')`)
    .orderBy(desc(sql`DATE_FORMAT(${sales.createdAt}, '%x-W%v')`));

  const monthlyRows = await db
    .select({
      period: sql<string>`DATE_FORMAT(${sales.createdAt}, '%Y-%m')`,
      salesCount: sql<number>`COUNT(*)`,
      subtotal: sql<number>`COALESCE(SUM(${sales.subtotal}), 0)`,
      discountAmount: sql<number>`COALESCE(SUM(${sales.discountAmount}), 0)`,
      revenue: sql<number>`COALESCE(SUM(${sales.totalAmount}), 0)`,
    })
    .from(sales)
    .where(gte(sales.createdAt, twelveMonthsAgo))
    .groupBy(sql`DATE_FORMAT(${sales.createdAt}, '%Y-%m')`)
    .orderBy(desc(sql`DATE_FORMAT(${sales.createdAt}, '%Y-%m')`));

  const perfRows = await db
    .select({
      productId: products.id,
      sku: products.sku,
      name: products.name,
      categoryName: categories.name,
      unitsSold: sql<number>`COALESCE(SUM(${saleItems.quantity}), 0)`,
      revenue: sql<number>`COALESCE(SUM(${saleItems.lineTotal}), 0)`,
      purchasePrice: products.purchasePrice,
      currentStock: products.quantity,
    })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .leftJoin(saleItems, eq(products.id, saleItems.productId))
    .groupBy(products.id)
    .orderBy(desc(sql`COALESCE(SUM(${saleItems.lineTotal}), 0)`));

  const [revAgg] = await db
    .select({
      totalRevenue: sql<number>`COALESCE(SUM(${sales.totalAmount}), 0)`,
      totalDiscounts: sql<number>`COALESCE(SUM(${sales.discountAmount}), 0)`,
      grossSalesCount: sql<number>`COUNT(*)`,
    })
    .from(sales);

  const allProducts = await listProducts({}, db);
  const totalUnits = allProducts.reduce((sum, p) => sum + p.quantity, 0);
  const totalCostValuation =
    Math.round(
      allProducts.reduce((sum, p) => sum + p.quantity * p.purchasePrice, 0) *
        100
    ) / 100;
  const totalRetailValuation =
    Math.round(
      allProducts.reduce((sum, p) => sum + p.quantity * p.sellingPrice, 0) * 100
    ) / 100;

  const grossSalesCount = Number(revAgg?.grossSalesCount ?? 0);
  const totalRevenue = toMoneyNumber(revAgg?.totalRevenue ?? 0);

  const mapPeriodRows = (rows: typeof dailyRows): SalesPeriodRow[] =>
    rows.map((r) => ({
      period: r.period,
      salesCount: Number(r.salesCount ?? 0),
      subtotal: toMoneyNumber(r.subtotal),
      discountAmount: toMoneyNumber(r.discountAmount),
      revenue: toMoneyNumber(r.revenue),
    }));

  return {
    dailySales: mapPeriodRows(dailyRows),
    weeklySales: mapPeriodRows(weeklyRows),
    monthlySales: mapPeriodRows(monthlyRows),
    productPerformance: perfRows.map((row) => {
      const unitsSold = Number(row.unitsSold ?? 0);
      const revenue = toMoneyNumber(row.revenue);
      const estimatedCost =
        Math.round(unitsSold * toMoneyNumber(row.purchasePrice) * 100) / 100;
      const estimatedProfit = Math.round((revenue - estimatedCost) * 100) / 100;
      return {
        productId: row.productId,
        sku: row.sku,
        name: row.name,
        categoryName: row.categoryName,
        unitsSold,
        revenue,
        estimatedCost,
        estimatedProfit,
        currentStock: row.currentStock,
      };
    }),
    inventoryReport: {
      totalSkus: allProducts.length,
      totalUnits,
      totalCostValuation,
      totalRetailValuation,
      lowStockCount: allProducts.filter(
        (p) => p.quantity > 0 && p.quantity <= p.lowStockThreshold
      ).length,
      outOfStockCount: allProducts.filter((p) => p.quantity === 0).length,
      items: allProducts,
    },
    revenueSummary: {
      totalRevenue,
      totalDiscounts: toMoneyNumber(revAgg?.totalDiscounts ?? 0),
      grossSalesCount,
      averageOrderValue:
        grossSalesCount > 0
          ? Math.round((totalRevenue / grossSalesCount) * 100) / 100
          : 0,
    },
  };
}
