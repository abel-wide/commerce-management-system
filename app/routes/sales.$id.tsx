import { Link } from "react-router";
import { ArrowLeft, Printer, Store } from "lucide-react";
import type { Route } from "./+types/sales.$id";
import { AppLayout } from "~/components/layout/AppLayout";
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
import { formatCurrency, formatDateTime } from "~/lib/utils";
import { requireStaffUser } from "~/services/auth.server";
import { getBusinessProfile } from "~/services/commerce.server";
import { requirePermission } from "~/services/rbac.server";
import { getSaleById } from "~/services/sales.server";

export async function loader({ request, params }: Route.LoaderArgs) {
  const user = await requireStaffUser(request);
  requirePermission(user, "sales:read");
  const business = getBusinessProfile();

  const saleId = Number(params.id);
  if (!Number.isInteger(saleId) || saleId <= 0) {
    throw new Response("Invalid receipt ID", { status: 400 });
  }

  const sale = await getSaleById(saleId);
  return { user, business, sale };
}

export default function SaleReceiptPage({ loaderData }: Route.ComponentProps) {
  const { user, business, sale } = loaderData;

  return (
    <AppLayout user={user} businessName={business.name}>
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="no-print flex items-center justify-between">
          <Button asChild variant="outline" size="sm">
            <Link to="/admin/sales">
              <ArrowLeft className="h-4 w-4" />
              Back to Orders &amp; POS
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
                  {sale.receiptNumber}
                </Badge>
                <p className="mt-1 text-xs text-muted-foreground">
                  Issued: {formatDateTime(sale.createdAt)}
                </p>
                <p className="text-xs text-muted-foreground">
                  Tax ID: {business.taxId}
                </p>
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-6 pt-6">
            <div className="grid gap-4 rounded-lg bg-muted/40 p-4 text-sm sm:grid-cols-3">
              <div>
                <p className="text-xs text-muted-foreground">Customer</p>
                <p className="font-medium">{sale.customerName}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Processed By</p>
                <p className="font-medium">{sale.cashierName}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Payment Method</p>
                <p className="font-medium">{sale.paymentMethod}</p>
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
                {(sale.items ?? []).map((item) => (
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
                <span>{formatCurrency(sale.subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">
                  Discount ({sale.discountPercent}%)
                </span>
                <span>-{formatCurrency(sale.discountAmount)}</span>
              </div>
              <div className="flex justify-between border-t pt-2 text-base font-bold">
                <span>Total Paid</span>
                <span className="text-primary">
                  {formatCurrency(sale.totalAmount)}
                </span>
              </div>
            </div>

            {sale.notes ? (
              <p className="rounded-md bg-muted/50 p-3 text-xs text-muted-foreground">
                <strong>Notes:</strong> {sale.notes}
              </p>
            ) : null}

            <p className="border-t pt-4 text-center text-xs text-muted-foreground">
              Thank you for your business! Official receipt generated by{" "}
              {business.name}.
            </p>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
