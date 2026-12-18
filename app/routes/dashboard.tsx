import { Link } from "react-router";
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Boxes,
  DollarSign,
  Package,
  PieChart,
  ShoppingBag,
  TrendingUp,
} from "lucide-react";
import type { Route } from "./+types/dashboard";
import { AppLayout } from "~/components/layout/AppLayout";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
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
import { formatCurrency, formatDateTime } from "~/lib/utils";
import { requireStaffUser } from "~/services/auth.server";
import { getBusinessProfile } from "~/services/commerce.server";
import { getDashboardMetrics } from "~/services/dashboard.server";
import { toSafeErrorMessage } from "~/services/errors.server";
import { requirePermission } from "~/services/rbac.server";

export async function loader({ request }: Route.LoaderArgs) {
  const user = await requireStaffUser(request);
  requirePermission(user, "dashboard:view");
  const business = getBusinessProfile();

  try {
    const metrics = await getDashboardMetrics();
    return { user, businessName: business.name, metrics, dbError: null as string | null };
  } catch (error) {
    return {
      user,
      businessName: business.name,
      metrics: {
        totalProducts: 0,
        totalSales: 0,
        totalRevenue: 0,
        totalInventoryUnits: 0,
        totalInventoryValue: 0,
        lowStockCount: 0,
        inStockCount: 0,
        outOfStockCount: 0,
        lowStockProducts: [],
        recentSales: [],
        dailySalesTrend: [],
        monthlyRevenueTrend: [],
        topSellingProducts: [],
      },
      dbError: toSafeErrorMessage(error),
    };
  }
}

export default function DashboardPage({ loaderData }: Route.ComponentProps) {
  const { user, businessName, metrics, dbError } = loaderData;

  const revenueChartData =
    metrics.monthlyRevenueTrend.length > 0
      ? metrics.monthlyRevenueTrend.map((m) => ({
          label: m.month,
          revenue: m.revenue,
          count: m.salesCount,
        }))
      : metrics.dailySalesTrend.map((d) => ({
          label: d.date.slice(5),
          revenue: d.revenue,
          count: d.salesCount,
        }));

  const maxBarRevenue = Math.max(
    1,
    ...revenueChartData.map((item) => item.revenue)
  );

  const totalStockSkus = Math.max(
    1,
    metrics.inStockCount + metrics.lowStockCount
  );
  const lowOnlyCount = Math.max(
    0,
    metrics.lowStockCount - metrics.outOfStockCount
  );
  const inStockPct = Math.round((metrics.inStockCount / totalStockSkus) * 100);
  const lowStockPct = Math.round((lowOnlyCount / totalStockSkus) * 100);
  const outStockPct = Math.max(0, 100 - inStockPct - lowStockPct);

  return (
    <AppLayout user={user} businessName={businessName}>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              Executive Dashboard
            </h1>
            <p className="text-sm text-muted-foreground">
              Unified analytics across online storefront orders, POS sales, and warehouse stock.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <Link to="/admin/products">Manage Products</Link>
            </Button>
            <Button asChild size="sm">
              <Link to="/admin/sales">New POS Sale</Link>
            </Button>
          </div>
        </div>

        {dbError ? (
          <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
            <strong>Database Notice:</strong> {dbError}
          </div>
        ) : null}

        {/* KPI Cards (InRetail style) */}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Total Revenue
              </CardTitle>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                <DollarSign className="h-4 w-4" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {formatCurrency(metrics.totalRevenue)}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Across {metrics.totalSales} total orders
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Total Orders &amp; Sales
              </CardTitle>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/15 text-primary">
                <ShoppingBag className="h-4 w-4" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{metrics.totalSales}</div>
              <p className="mt-1 text-xs text-muted-foreground">
                Online storefront + POS register
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Low Stock Items
              </CardTitle>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400">
                <AlertTriangle className="h-4 w-4" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{metrics.lowStockCount}</div>
              <p className="mt-1 text-xs text-muted-foreground">
                {metrics.outOfStockCount} out of stock · {lowOnlyCount} low
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Active Products
              </CardTitle>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
                <Boxes className="h-4 w-4" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{metrics.totalProducts}</div>
              <p className="mt-1 text-xs text-muted-foreground">
                {metrics.totalInventoryUnits.toLocaleString()} units ·{" "}
                {formatCurrency(metrics.totalInventoryValue)} retail
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Visual Charts Grid: Revenue Bar Chart + Stock Health Donut */}
        <div className="grid gap-6 lg:grid-cols-7">
          <Card className="lg:col-span-4">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <BarChart3 className="h-5 w-5 text-primary" />
                  Revenue Performance
                </CardTitle>
                <CardDescription>
                  Monthly / recent period revenue trajectory
                </CardDescription>
              </div>
              <Badge variant="outline">Live MySQL</Badge>
            </CardHeader>
            <CardContent>
              {revenueChartData.length === 0 ? (
                <div className="flex h-56 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
                  No sales recorded yet. Place an order to visualize revenue bars.
                </div>
              ) : (
                <div className="flex h-56 items-end gap-3 pt-4">
                  {revenueChartData.map((bar) => {
                    const heightPct = Math.max(
                      10,
                      Math.round((bar.revenue / maxBarRevenue) * 100)
                    );
                    return (
                      <div
                        key={bar.label}
                        className="group flex flex-1 flex-col items-center gap-2"
                      >
                        <span className="text-[11px] font-semibold text-muted-foreground group-hover:text-foreground">
                          {formatCurrency(bar.revenue)}
                        </span>
                        <div className="flex h-40 w-full items-end justify-center rounded-md bg-muted/40 p-1">
                          <div
                            className="w-full max-w-12 rounded-t-md bg-primary transition-all group-hover:opacity-90"
                            style={{ height: `${heightPct}%` }}
                            title={`${bar.label}: ${formatCurrency(bar.revenue)} (${bar.count} orders)`}
                          />
                        </div>
                        <span className="text-xs font-medium text-muted-foreground">
                          {bar.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Inventory Health Donut (Ecomora inspired) */}
          <Card className="lg:col-span-3">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <PieChart className="h-5 w-5 text-primary" />
                  Inventory Health
                </CardTitle>
                <CardDescription>
                  Active SKU distribution by stock threshold
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="flex flex-col items-center justify-center gap-6 sm:flex-row">
              <div
                className="relative flex h-40 w-40 shrink-0 items-center justify-center rounded-full"
                style={{
                  background: `conic-gradient(
                    #10b981 0% ${inStockPct}%,
                    #f59e0b ${inStockPct}% ${inStockPct + lowStockPct}%,
                    #ef4444 ${inStockPct + lowStockPct}% 100%
                  )`,
                }}
              >
                <div className="flex h-28 w-28 flex-col items-center justify-center rounded-full bg-card">
                  <span className="text-2xl font-bold">
                    {metrics.totalProducts}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    Total SKUs
                  </span>
                </div>
              </div>

              <div className="w-full space-y-3 text-sm">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <span className="h-3 w-3 rounded-full bg-emerald-500" />
                    In Stock
                  </span>
                  <strong>
                    {metrics.inStockCount} ({inStockPct}%)
                  </strong>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <span className="h-3 w-3 rounded-full bg-amber-500" />
                    Low Stock
                  </span>
                  <strong>
                    {lowOnlyCount} ({lowStockPct}%)
                  </strong>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <span className="h-3 w-3 rounded-full bg-red-500" />
                    Out of Stock
                  </span>
                  <strong>
                    {metrics.outOfStockCount} ({outStockPct}%)
                  </strong>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Needs Attention + Top Selling Products */}
        <div className="grid gap-6 lg:grid-cols-7">
          <Card className="lg:col-span-4">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  Needs Attention
                  {metrics.lowStockCount > 0 ? (
                    <Badge variant="destructive">
                      {metrics.lowStockCount} items
                    </Badge>
                  ) : null}
                </CardTitle>
                <CardDescription>
                  Products at or below reorder point
                </CardDescription>
              </div>
              <Button asChild variant="ghost" size="sm">
                <Link to="/admin/inventory">
                  View All <ArrowUpRight className="h-4 w-4" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              {metrics.lowStockProducts.length === 0 ? (
                <div className="flex h-40 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
                  All products are adequately stocked.
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>SKU</TableHead>
                      <TableHead>Product</TableHead>
                      <TableHead>Stock</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {metrics.lowStockProducts.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="font-mono text-xs">
                          {item.sku}
                        </TableCell>
                        <TableCell className="font-medium">{item.name}</TableCell>
                        <TableCell>
                          {item.quantity} / {item.lowStockThreshold}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              item.quantity === 0 ? "destructive" : "warning"
                            }
                          >
                            {item.quantity === 0 ? "Out of Stock" : "Low Stock"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button asChild size="sm">
                            <Link to="/admin/inventory">Reorder</Link>
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-3">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <TrendingUp className="h-5 w-5 text-primary" />
                  Top Selling Products
                </CardTitle>
                <CardDescription>
                  Best performers by generated revenue
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {metrics.topSellingProducts.length === 0 ? (
                <div className="flex h-40 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
                  No product sales recorded yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {metrics.topSellingProducts.map((item) => (
                    <div
                      key={item.productId}
                      className="flex items-center justify-between rounded-lg border p-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-muted">
                          <Package className="h-4 w-4 text-primary" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">
                            {item.name}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {item.sku} · {item.unitsSold} units sold
                          </p>
                        </div>
                      </div>
                      <span className="font-bold text-primary">
                        {formatCurrency(item.revenue)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Recent Orders & POS Transactions */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Orders &amp; POS Sales</CardTitle>
              <CardDescription>
                Combined stream of online storefront orders and in-store sales
              </CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link to="/admin/sales">
                View all <ArrowUpRight className="h-4 w-4" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {metrics.recentSales.length === 0 ? (
              <div className="py-10 text-center text-sm text-muted-foreground">
                No transactions yet.
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Receipt</TableHead>
                    <TableHead>Channel</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Payment</TableHead>
                    <TableHead>Total</TableHead>
                    <TableHead>Date</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {metrics.recentSales.map((sale) => (
                    <TableRow key={sale.id}>
                      <TableCell className="font-mono text-xs font-semibold">
                        <Link
                          to={`/admin/sales/${sale.id}`}
                          className="text-primary hover:underline"
                        >
                          {sale.receiptNumber}
                        </Link>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            sale.orderChannel === "ONLINE"
                              ? "default"
                              : "secondary"
                          }
                        >
                          {sale.orderChannel}
                        </Badge>
                      </TableCell>
                      <TableCell>{sale.customerName}</TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            sale.orderStatus === "COMPLETED"
                              ? "success"
                              : "warning"
                          }
                        >
                          {sale.orderStatus}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{sale.paymentMethod}</Badge>
                      </TableCell>
                      <TableCell className="font-semibold">
                        {formatCurrency(sale.totalAmount)}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDateTime(sale.createdAt)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
