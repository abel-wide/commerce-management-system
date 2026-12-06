import { BarChart3, Boxes, DollarSign, TrendingUp } from "lucide-react";
import type { Route } from "./+types/reports";
import { AppLayout } from "~/components/layout/AppLayout";
import { Badge } from "~/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { formatCurrency } from "~/lib/utils";
import { requireAuthenticatedUser } from "~/services/auth.server";
import { getBusinessProfile } from "~/services/commerce.server";
import { requirePermission } from "~/services/rbac.server";
import { getReportsBundle } from "~/services/report.server";
import type { SalesPeriodRow } from "~/types/commerce";

export async function loader({ request }: Route.LoaderArgs) {
  const user = await requireAuthenticatedUser(request);
  requirePermission(user, "reports:view");
  const business = getBusinessProfile();
  const reports = await getReportsBundle();
  return { user, businessName: business.name, reports };
}

function PeriodSalesTable({
  rows,
  emptyLabel,
}: {
  rows: SalesPeriodRow[];
  emptyLabel: string;
}) {
  if (rows.length === 0) {
    return (
      <div className="rounded-lg border border-dashed py-10 text-center text-sm text-muted-foreground">
        {emptyLabel}
      </div>
    );
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Period</TableHead>
          <TableHead>Transactions</TableHead>
          <TableHead>Gross Subtotal</TableHead>
          <TableHead>Discounts</TableHead>
          <TableHead>Net Revenue</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.period}>
            <TableCell className="font-mono text-xs font-semibold">
              {row.period}
            </TableCell>
            <TableCell>{row.salesCount}</TableCell>
            <TableCell>{formatCurrency(row.subtotal)}</TableCell>
            <TableCell className="text-muted-foreground">
              -{formatCurrency(row.discountAmount)}
            </TableCell>
            <TableCell className="font-semibold text-primary">
              {formatCurrency(row.revenue)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export default function ReportsPage({ loaderData }: Route.ComponentProps) {
  const { user, businessName, reports } = loaderData;
  const { revenueSummary, inventoryReport } = reports;

  return (
    <AppLayout user={user} businessName={businessName}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Reports & Analytics
          </h1>
          <p className="text-sm text-muted-foreground">
            Daily, weekly, and monthly sales performance, product profitability, and inventory valuation.
          </p>
        </div>

        {/* Revenue & Valuation KPIs */}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Total Net Revenue
              </CardTitle>
              <DollarSign className="h-4 w-4 text-emerald-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {formatCurrency(revenueSummary.totalRevenue)}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Discounts given: {formatCurrency(revenueSummary.totalDiscounts)}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Average Order Value
              </CardTitle>
              <TrendingUp className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {formatCurrency(revenueSummary.averageOrderValue)}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Across {revenueSummary.grossSalesCount} sales
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Inventory Cost Valuation
              </CardTitle>
              <Boxes className="h-4 w-4 text-amber-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {formatCurrency(inventoryReport.totalCostValuation)}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {inventoryReport.totalUnits} total units across{" "}
                {inventoryReport.totalSkus} SKUs
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Inventory Retail Valuation
              </CardTitle>
              <BarChart3 className="h-4 w-4 text-indigo-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {formatCurrency(inventoryReport.totalRetailValuation)}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Low stock: {inventoryReport.lowStockCount} · Out:{" "}
                {inventoryReport.outOfStockCount}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Report Tabs */}
        <Tabs defaultValue="daily">
          <TabsList className="flex flex-wrap h-auto">
            <TabsTrigger value="daily">Daily Sales</TabsTrigger>
            <TabsTrigger value="weekly">Weekly Sales</TabsTrigger>
            <TabsTrigger value="monthly">Monthly Sales</TabsTrigger>
            <TabsTrigger value="products">Product Performance</TabsTrigger>
            <TabsTrigger value="inventory">Inventory Valuation</TabsTrigger>
          </TabsList>

          <TabsContent value="daily">
            <Card>
              <CardHeader>
                <CardTitle>Daily Sales Report (Last 30 Days)</CardTitle>
                <CardDescription>
                  Day-by-day revenue and discount breakdown.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <PeriodSalesTable
                  rows={reports.dailySales}
                  emptyLabel="No daily sales data available yet."
                />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="weekly">
            <Card>
              <CardHeader>
                <CardTitle>Weekly Sales Report (Last 12 Weeks)</CardTitle>
                <CardDescription>
                  Aggregated ISO week sales volume and net revenue.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <PeriodSalesTable
                  rows={reports.weeklySales}
                  emptyLabel="No weekly sales data available yet."
                />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="monthly">
            <Card>
              <CardHeader>
                <CardTitle>Monthly Sales Report (Last 12 Months)</CardTitle>
                <CardDescription>
                  Monthly revenue trends for executive planning.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <PeriodSalesTable
                  rows={reports.monthlySales}
                  emptyLabel="No monthly sales data available yet."
                />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="products">
            <Card>
              <CardHeader>
                <CardTitle>Product Performance & Profit Estimate</CardTitle>
                <CardDescription>
                  Ranked by generated sales revenue and estimated gross profit.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Product</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Units Sold</TableHead>
                      <TableHead>Revenue</TableHead>
                      <TableHead>Est. Cost</TableHead>
                      <TableHead>Est. Profit</TableHead>
                      <TableHead>Current Stock</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {reports.productPerformance.map((row) => (
                      <TableRow key={row.productId}>
                        <TableCell>
                          <p className="font-medium">{row.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {row.sku}
                          </p>
                        </TableCell>
                        <TableCell>{row.categoryName}</TableCell>
                        <TableCell>{row.unitsSold}</TableCell>
                        <TableCell className="font-semibold">
                          {formatCurrency(row.revenue)}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {formatCurrency(row.estimatedCost)}
                        </TableCell>
                        <TableCell className="font-semibold text-emerald-600 dark:text-emerald-400">
                          {formatCurrency(row.estimatedProfit)}
                        </TableCell>
                        <TableCell>{row.currentStock}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="inventory">
            <Card>
              <CardHeader>
                <CardTitle>Inventory Valuation Report</CardTitle>
                <CardDescription>
                  Cost vs. retail valuation across active stock items.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>SKU</TableHead>
                      <TableHead>Product</TableHead>
                      <TableHead>Qty</TableHead>
                      <TableHead>Unit Cost</TableHead>
                      <TableHead>Total Cost Value</TableHead>
                      <TableHead>Total Retail Value</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {inventoryReport.items.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="font-mono text-xs">
                          {item.sku}
                        </TableCell>
                        <TableCell className="font-medium">{item.name}</TableCell>
                        <TableCell>{item.quantity}</TableCell>
                        <TableCell>
                          {formatCurrency(item.purchasePrice)}
                        </TableCell>
                        <TableCell>
                          {formatCurrency(item.quantity * item.purchasePrice)}
                        </TableCell>
                        <TableCell className="font-semibold">
                          {formatCurrency(item.quantity * item.sellingPrice)}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              item.quantity === 0
                                ? "destructive"
                                : item.quantity <= item.lowStockThreshold
                                  ? "warning"
                                  : "success"
                            }
                          >
                            {item.quantity === 0
                              ? "Out of Stock"
                              : item.quantity <= item.lowStockThreshold
                                ? "Low Stock"
                                : "Healthy"}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </AppLayout>
  );
}
