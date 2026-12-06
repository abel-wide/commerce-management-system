import { Link } from "react-router";
import {
  AlertTriangle,
  ArrowUpRight,
  Boxes,
  DollarSign,
  Package,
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
import { requireAuthenticatedUser } from "~/services/auth.server";
import { getBusinessProfile } from "~/services/commerce.server";
import { getDashboardMetrics } from "~/services/dashboard.server";
import { toSafeErrorMessage } from "~/services/errors.server";
import { requirePermission } from "~/services/rbac.server";

export async function loader({ request }: Route.LoaderArgs) {
  const user = await requireAuthenticatedUser(request);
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
        lowStockProducts: [],
        recentSales: [],
        dailySalesTrend: [],
      },
      dbError: toSafeErrorMessage(error),
    };
  }
}

export default function DashboardPage({ loaderData }: Route.ComponentProps) {
  const { user, businessName, metrics, dbError } = loaderData;
  const maxTrendRevenue = Math.max(
    1,
    ...metrics.dailySalesTrend.map((d) => d.revenue)
  );

  return (
    <AppLayout user={user} businessName={businessName}>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
            <p className="text-sm text-muted-foreground">
              Real-time overview of products, inventory, sales, and revenue.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <Link to="/products">Manage Products</Link>
            </Button>
            <Button asChild size="sm">
              <Link to="/sales">New Sale</Link>
            </Button>
          </div>
        </div>

        {dbError ? (
          <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
            <strong>Database Notice:</strong> {dbError}
          </div>
        ) : null}

        {/* KPI Cards */}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Total Revenue
              </CardTitle>
              <DollarSign className="h-4 w-4 text-emerald-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {formatCurrency(metrics.totalRevenue)}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Across {metrics.totalSales} completed transactions
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Total Sales
              </CardTitle>
              <ShoppingBag className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{metrics.totalSales}</div>
              <p className="mt-1 text-xs text-muted-foreground">
                Receipts issued and settled
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Total Products
              </CardTitle>
              <Package className="h-4 w-4 text-indigo-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{metrics.totalProducts}</div>
              <p className="mt-1 text-xs text-muted-foreground">
                Active catalog SKUs
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Total Inventory
              </CardTitle>
              <Boxes className="h-4 w-4 text-amber-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {metrics.totalInventoryUnits.toLocaleString()} units
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Retail value {formatCurrency(metrics.totalInventoryValue)}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Trend & Low Stock Grid */}
        <div className="grid gap-6 lg:grid-cols-7">
          <Card className="lg:col-span-4">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Sales Statistics (Last 7 Days)</CardTitle>
                <CardDescription>
                  Daily revenue performance and order volume
                </CardDescription>
              </div>
              <TrendingUp className="h-5 w-5 text-primary" />
            </CardHeader>
            <CardContent>
              {metrics.dailySalesTrend.length === 0 ? (
                <div className="flex h-48 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
                  No sales recorded in the last 7 days.
                </div>
              ) : (
                <div className="space-y-3">
                  {metrics.dailySalesTrend.map((day) => {
                    const widthPct = Math.max(
                      6,
                      Math.round((day.revenue / maxTrendRevenue) * 100)
                    );
                    return (
                      <div key={day.date} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium">{day.date}</span>
                          <span className="text-muted-foreground">
                            {day.salesCount} sales ·{" "}
                            <strong className="text-foreground">
                              {formatCurrency(day.revenue)}
                            </strong>
                          </span>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-secondary">
                          <div
                            className="h-full rounded-full bg-primary transition-all"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-3">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  Low Stock Alerts
                  {metrics.lowStockCount > 0 ? (
                    <Badge variant="destructive">{metrics.lowStockCount}</Badge>
                  ) : null}
                </CardTitle>
                <CardDescription>
                  Products at or below reorder threshold
                </CardDescription>
              </div>
              <AlertTriangle className="h-5 w-5 text-amber-500" />
            </CardHeader>
            <CardContent>
              {metrics.lowStockProducts.length === 0 ? (
                <div className="flex h-48 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
                  All products are adequately stocked.
                </div>
              ) : (
                <div className="space-y-3">
                  {metrics.lowStockProducts.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between rounded-lg border p-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {item.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          SKU: {item.sku} · Threshold: {item.lowStockThreshold}
                        </p>
                      </div>
                      <Badge
                        variant={item.quantity === 0 ? "destructive" : "warning"}
                      >
                        {item.quantity === 0
                          ? "Out of stock"
                          : `${item.quantity} left`}
                      </Badge>
                    </div>
                  ))}
                  <Button asChild variant="outline" size="sm" className="w-full">
                    <Link to="/inventory">Open Inventory Console</Link>
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Recent Transactions */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Transactions</CardTitle>
              <CardDescription>
                Latest sales receipts processed in the system
              </CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link to="/sales">
                View all <ArrowUpRight className="h-4 w-4" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {metrics.recentSales.length === 0 ? (
              <div className="py-10 text-center text-sm text-muted-foreground">
                No transactions yet. Create your first sale to populate this table.
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Receipt</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Cashier</TableHead>
                    <TableHead>Payment</TableHead>
                    <TableHead>Total</TableHead>
                    <TableHead>Date</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {metrics.recentSales.map((sale) => (
                    <TableRow key={sale.id}>
                      <TableCell className="font-medium">
                        <Link
                          to={`/sales/${sale.id}`}
                          className="text-primary hover:underline"
                        >
                          {sale.receiptNumber}
                        </Link>
                      </TableCell>
                      <TableCell>{sale.customerName}</TableCell>
                      <TableCell>{sale.cashierName}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{sale.paymentMethod}</Badge>
                      </TableCell>
                      <TableCell className="font-semibold">
                        {formatCurrency(sale.totalAmount)}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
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
