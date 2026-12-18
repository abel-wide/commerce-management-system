import * as React from "react";
import { Link, useSearchParams } from "react-router";
import { ArrowLeft, CheckCircle2, Printer, Store } from "lucide-react";
import type { Route } from "./+types/orders.$id";
import { useCart } from "~/components/store/CartContext";
import { StoreLayout } from "~/components/store/StoreLayout";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table";
import { isStaffUser } from "~/lib/permissions";
import { formatCurrency, formatDateTime } from "~/lib/utils";
import { requireAuthenticatedUser } from "~/services/auth.server";
import { getBusinessProfile } from "~/services/commerce.server";
import { getSaleById } from "~/services/sales.server";

export async function loader({ request, params }: Route.LoaderArgs) {
  const user = await requireAuthenticatedUser(request);
  const business = getBusinessProfile();

  const orderId = Number(params.id);
  if (!Number.isInteger(orderId) || orderId <= 0) {
    throw new Response("Invalid order ID", { status: 400 });
  }

  const order = await getSaleById(orderId);
  const isOwner = order.customerId === user.id || order.cashierId === user.id;
  if (!isOwner && !isStaffUser(user)) {
    throw new Response("Forbidden: you cannot access another customer's order.", {
      status: 403,
    });
  }

  return { user, business, order };
}

export default function CustomerOrderReceiptPage({
  loaderData,
}: Route.ComponentProps) {
  const { user, business, order } = loaderData;
  const [searchParams] = useSearchParams();
  const { clearCart } = useCart();
  const justPlaced = searchParams.get("placed") === "1";

  React.useEffect(() => {
    if (justPlaced) {
      clearCart();
    }
  }, [justPlaced, clearCart]);

  return (
    <StoreLayout user={user} business={business}>
      <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        {justPlaced ? (
          <div className="no-print flex items-center gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-5 w-5 shrink-0" />
            <span>
              Thank you! Order <strong>{order.receiptNumber}</strong> has been
              placed and your stock is reserved.
            </span>
          </div>
        ) : null}

        <div className="no-print flex items-center justify-between">
          <Button asChild variant="outline" size="sm">
            <Link to="/orders">
              <ArrowLeft className="h-4 w-4" />
              Back to Order History
            </Link>
          </Button>
          <Button type="button" onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            Print Receipt
          </Button>
        </div>

        <Card className="border-2">
          <CardHeader className="border-b">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <Store className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle className="text-xl">{business.name}</CardTitle>
                  <p className="text-xs text-muted-foreground">
                    {business.address}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {business.phone} · {business.email}
                  </p>
                </div>
              </div>

              <div className="text-left sm:text-right">
                <Badge variant="outline" className="font-mono text-xs">
                  {order.receiptNumber}
                </Badge>
                <p className="mt-1 text-xs text-muted-foreground">
                  Placed: {formatDateTime(order.createdAt)}
                </p>
                <Badge className="mt-1" variant="secondary">
                  {order.orderStatus}
                </Badge>
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-6 pt-6">
            <div className="grid gap-4 rounded-lg bg-muted/40 p-4 text-sm sm:grid-cols-3">
              <div>
                <p className="text-xs text-muted-foreground">Recipient</p>
                <p className="font-medium">{order.customerName}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Payment</p>
                <p className="font-medium">{order.paymentMethod}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Shipping Address</p>
                <p className="font-medium">
                  {order.shippingAddress ?? "In-Store Pickup"}
                </p>
              </div>
            </div>

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Item</TableHead>
                  <TableHead className="text-right">Unit Price</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead className="text-right">Line Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(order.items ?? []).map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="font-medium">
                      {item.productNameSnapshot}
                    </TableCell>
                    <TableCell className="text-right">
                      {formatCurrency(item.unitPrice)}
                    </TableCell>
                    <TableCell className="text-right">{item.quantity}</TableCell>
                    <TableCell className="text-right font-semibold">
                      {formatCurrency(item.lineTotal)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            <div className="ml-auto max-w-xs space-y-2 border-t pt-4 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Subtotal</span>
                <span>{formatCurrency(order.subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Delivery</span>
                <span>Free</span>
              </div>
              <div className="flex justify-between border-t pt-2 text-base font-bold">
                <span>Total Paid</span>
                <span className="text-primary">
                  {formatCurrency(order.totalAmount)}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </StoreLayout>
  );
}
