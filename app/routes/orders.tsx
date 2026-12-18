import { Link } from "react-router";
import { PackageCheck, Receipt } from "lucide-react";
import type { Route } from "./+types/orders";
import { StoreLayout } from "~/components/store/StoreLayout";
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
import { listCustomerOrders } from "~/services/sales.server";

export async function loader({ request }: Route.LoaderArgs) {
  const user = await requireAuthenticatedUser(request);
  const business = getBusinessProfile();
  const orders = await listCustomerOrders(user.id);
  return { user, business, orders };
}

export default function CustomerOrdersPage({
  loaderData,
}: Route.ComponentProps) {
  const { user, business, orders } = loaderData;

  return (
    <StoreLayout user={user} business={business}>
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="flex items-center gap-2 text-3xl font-bold tracking-tight">
              <PackageCheck className="h-7 w-7 text-primary" />
              Order History
            </h1>
            <p className="text-sm text-muted-foreground">
              Track your online purchases and view official receipts.
            </p>
          </div>
          <Button asChild>
            <Link to="/shop">Continue Shopping</Link>
          </Button>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Your Orders ({orders.length})</CardTitle>
            <CardDescription>
              All orders placed under {user.email}.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {orders.length === 0 ? (
              <div className="rounded-lg border border-dashed py-12 text-center text-sm text-muted-foreground">
                You have not placed any orders yet.
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Order #</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Payment</TableHead>
                    <TableHead>Delivery Address</TableHead>
                    <TableHead>Total</TableHead>
                    <TableHead className="text-right">Receipt</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {orders.map((order) => (
                    <TableRow key={order.id}>
                      <TableCell className="font-mono text-xs font-semibold">
                        {order.receiptNumber}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDateTime(order.createdAt)}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            order.orderStatus === "COMPLETED"
                              ? "success"
                              : order.orderStatus === "SHIPPED"
                                ? "default"
                                : "warning"
                          }
                        >
                          {order.orderStatus}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{order.paymentMethod}</Badge>
                      </TableCell>
                      <TableCell className="max-w-xs truncate text-xs text-muted-foreground">
                        {order.shippingAddress ?? "Store Pickup"}
                      </TableCell>
                      <TableCell className="font-semibold">
                        {formatCurrency(order.totalAmount)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button asChild variant="outline" size="sm">
                          <Link to={`/orders/${order.id}`}>
                            <Receipt className="h-3.5 w-3.5" />
                            View
                          </Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </StoreLayout>
  );
}
