import * as React from "react";
import {
  Form,
  Link,
  useActionData,
  useNavigation,
  useSearchParams,
} from "react-router";
import {
  Plus,
  Receipt,
  Search,
  ShoppingCart,
  Trash2,
} from "lucide-react";
import type { Route } from "./+types/sales";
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
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table";
import { useToast } from "~/components/ui/toast";
import { hasPermission } from "~/lib/permissions";
import { formatCurrency, formatDateTime } from "~/lib/utils";
import { createSaleSchema } from "~/schemas/sales.schema";
import { requireStaffUser } from "~/services/auth.server";
import { getBusinessProfile } from "~/services/commerce.server";
import { toSafeErrorMessage } from "~/services/errors.server";
import { listProducts } from "~/services/product.server";
import { requirePermission } from "~/services/rbac.server";
import {
  createSale,
  listSales,
  updateOrderStatus,
} from "~/services/sales.server";
import type { OrderStatus } from "~/types/commerce";

interface CartLine {
  productId: number;
  name: string;
  sku: string;
  unitPrice: number;
  maxStock: number;
  quantity: number;
}

export async function loader({ request }: Route.LoaderArgs) {
  const user = await requireStaffUser(request);
  requirePermission(user, "sales:read");
  const business = getBusinessProfile();

  const url = new URL(request.url);
  const search = url.searchParams.get("q") ?? "";
  const paymentMethod = url.searchParams.get("paymentMethod") ?? "";
  const orderChannel = url.searchParams.get("orderChannel") ?? "";
  const startDate = url.searchParams.get("startDate") ?? "";
  const endDate = url.searchParams.get("endDate") ?? "";

  const [products, salesHistory] = await Promise.all([
    listProducts(),
    listSales({ search, paymentMethod, orderChannel, startDate, endDate }),
  ]);

  return {
    user,
    businessName: business.name,
    products,
    salesHistory,
    filters: { search, paymentMethod, orderChannel, startDate, endDate },
  };
}

export async function action({ request }: Route.ActionArgs) {
  const user = await requireStaffUser(request);
  const formData = await request.formData();
  const intent = String(formData.get("intent") ?? "createSale");

  if (intent === "updateOrderStatus") {
    requirePermission(user, "sales:create");
    const saleId = Number(formData.get("saleId"));
    const status = String(formData.get("orderStatus") ?? "");
    if (
      !Number.isInteger(saleId) ||
      saleId <= 0 ||
      !["PENDING", "PROCESSING", "SHIPPED", "COMPLETED"].includes(status)
    ) {
      return { ok: false, message: "Invalid order status update.", saleId: null };
    }
    try {
      await updateOrderStatus(saleId, status as OrderStatus);
      return {
        ok: true,
        message: `Order status updated to ${status}.`,
        saleId: null,
      };
    } catch (error) {
      return { ok: false, message: toSafeErrorMessage(error), saleId: null };
    }
  }

  requirePermission(user, "sales:create");

  const itemsRaw = String(formData.get("itemsJson") ?? "[]");
  let parsedItems: unknown;
  try {
    parsedItems = JSON.parse(itemsRaw);
  } catch {
    return { ok: false, message: "Malformed cart items payload.", saleId: null };
  }

  const parsed = createSaleSchema.safeParse({
    customerName: formData.get("customerName") || "Walk-in Customer",
    discountPercent: formData.get("discountPercent") || 0,
    paymentMethod: formData.get("paymentMethod") || "CASH",
    notes: formData.get("notes") || "",
    items: parsedItems,
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Invalid sale input.",
      saleId: null,
    };
  }

  try {
    const created = await createSale(parsed.data, user);
    return {
      ok: true,
      message: `Sale ${created.receiptNumber} completed (${formatCurrency(created.totalAmount)}).`,
      saleId: created.id,
    };
  } catch (error) {
    return { ok: false, message: toSafeErrorMessage(error), saleId: null };
  }
}

export default function SalesPage({ loaderData }: Route.ComponentProps) {
  const { user, businessName, products, salesHistory, filters } = loaderData;
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const [, setSearchParams] = useSearchParams();
  const { notify } = useToast();

  const canCreate = hasPermission(user, "sales:create");
  const canDiscount = hasPermission(user, "sales:discount");
  const isBusy = navigation.state === "submitting";

  const availableProducts = products.filter((p) => p.quantity > 0);
  const [selectedProductId, setSelectedProductId] = React.useState<number>(
    availableProducts[0]?.id ?? 0
  );
  const [cart, setCart] = React.useState<CartLine[]>([]);
  const [discountPercent, setDiscountPercent] = React.useState<number>(0);

  React.useEffect(() => {
    if (!actionData) return;
    notify({
      type: actionData.ok ? "success" : "error",
      title: actionData.ok ? "Success" : "Action Error",
      description: actionData.message,
    });
    if (actionData.ok && actionData.saleId) {
      setCart([]);
      setDiscountPercent(0);
    }
  }, [actionData, notify]);

  function addToCart(): void {
    const prod = availableProducts.find((p) => p.id === selectedProductId);
    if (!prod) return;

    setCart((prev) => {
      const existing = prev.find((line) => line.productId === prod.id);
      if (existing) {
        if (existing.quantity >= prod.quantity) {
          notify({
            type: "error",
            title: "Stock Limit Reached",
            description: `Only ${prod.quantity} units available for ${prod.name}.`,
          });
          return prev;
        }
        return prev.map((line) =>
          line.productId === prod.id
            ? { ...line, quantity: line.quantity + 1 }
            : line
        );
      }
      return [
        ...prev,
        {
          productId: prod.id,
          name: prod.name,
          sku: prod.sku,
          unitPrice: prod.sellingPrice,
          maxStock: prod.quantity,
          quantity: 1,
        },
      ];
    });
  }

  function updateQuantity(productId: number, qty: number): void {
    setCart((prev) =>
      prev.map((line) => {
        if (line.productId !== productId) return line;
        const clamped = Math.max(1, Math.min(line.maxStock, qty || 1));
        return { ...line, quantity: clamped };
      })
    );
  }

  function removeLine(productId: number): void {
    setCart((prev) => prev.filter((line) => line.productId !== productId));
  }

  const subtotal = cart.reduce(
    (sum, line) => sum + line.unitPrice * line.quantity,
    0
  );
  const effectiveDiscount = canDiscount
    ? Math.max(0, Math.min(100, discountPercent))
    : 0;
  const discountAmount =
    Math.round(subtotal * (effectiveDiscount / 100) * 100) / 100;
  const totalAmount = Math.max(
    0,
    Math.round((subtotal - discountAmount) * 100) / 100
  );

  return (
    <AppLayout user={user} businessName={businessName}>
      <div className="space-y-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              Orders &amp; POS Sales Management
            </h1>
            <p className="text-sm text-muted-foreground">
              Process in-store POS checkouts, manage online customer orders, and print receipts.
            </p>
          </div>
          {actionData?.ok && actionData.saleId ? (
            <Button asChild size="sm">
              <Link to={`/admin/sales/${actionData.saleId}`}>
                <Receipt className="h-4 w-4" />
                View Latest Receipt
              </Link>
            </Button>
          ) : null}
        </div>

        {/* New POS Sale Card */}
        {canCreate ? (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShoppingCart className="h-5 w-5 text-primary" />
                Create New POS Sale
              </CardTitle>
              <CardDescription>
                Select in-stock products; prices and stock availability are verified transactionally on the server.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="flex flex-col gap-3 sm:flex-row">
                <select
                  value={selectedProductId}
                  onChange={(e) => setSelectedProductId(Number(e.target.value))}
                  className="h-9 flex-1 rounded-md border border-input bg-background px-3 text-sm"
                >
                  {availableProducts.length === 0 ? (
                    <option value={0}>No in-stock products available</option>
                  ) : (
                    availableProducts.map((product) => (
                      <option key={product.id} value={product.id}>
                        {product.name} ({product.sku}) —{" "}
                        {formatCurrency(product.sellingPrice)} [
                        {product.quantity} in stock]
                      </option>
                    ))
                  )}
                </select>
                <Button
                  type="button"
                  onClick={addToCart}
                  disabled={availableProducts.length === 0}
                >
                  <Plus className="h-4 w-4" />
                  Add Item
                </Button>
              </div>

              {cart.length > 0 ? (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Product</TableHead>
                      <TableHead>Unit Price</TableHead>
                      <TableHead className="w-32">Quantity</TableHead>
                      <TableHead>Line Total</TableHead>
                      <TableHead className="text-right">Remove</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {cart.map((line) => (
                      <TableRow key={line.productId}>
                        <TableCell>
                          <p className="font-medium">{line.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {line.sku} · Max: {line.maxStock}
                          </p>
                        </TableCell>
                        <TableCell>{formatCurrency(line.unitPrice)}</TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            min={1}
                            max={line.maxStock}
                            value={line.quantity}
                            onChange={(e) =>
                              updateQuantity(
                                line.productId,
                                Number(e.target.value)
                              )
                            }
                          />
                        </TableCell>
                        <TableCell className="font-semibold">
                          {formatCurrency(line.unitPrice * line.quantity)}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => removeLine(line.productId)}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : (
                <div className="rounded-lg border border-dashed py-8 text-center text-sm text-muted-foreground">
                  Cart is empty. Select a product above and click "Add Item".
                </div>
              )}

              <Form
                method="post"
                className="grid gap-4 border-t pt-4 md:grid-cols-4"
              >
                <input type="hidden" name="intent" value="createSale" />
                <input
                  type="hidden"
                  name="itemsJson"
                  value={JSON.stringify(
                    cart.map((line) => ({
                      productId: line.productId,
                      quantity: line.quantity,
                    }))
                  )}
                />

                <div className="space-y-1.5">
                  <Label htmlFor="customerName">Customer Name</Label>
                  <Input
                    id="customerName"
                    name="customerName"
                    defaultValue="Walk-in Customer"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="paymentMethod">Payment Method</Label>
                  <select
                    id="paymentMethod"
                    name="paymentMethod"
                    defaultValue="CASH"
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  >
                    <option value="CASH">Cash</option>
                    <option value="CARD">Card</option>
                    <option value="TRANSFER">Bank Transfer</option>
                    <option value="MOBILE">Mobile Payment</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="discountPercent">
                    Discount (%) {!canDiscount ? "(Locked)" : ""}
                  </Label>
                  <Input
                    id="discountPercent"
                    name="discountPercent"
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    readOnly={!canDiscount}
                    value={effectiveDiscount}
                    onChange={(e) =>
                      setDiscountPercent(Number(e.target.value) || 0)
                    }
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="notes">Notes (optional)</Label>
                  <Input
                    id="notes"
                    name="notes"
                    placeholder="Order reference..."
                  />
                </div>

                <div className="flex flex-col justify-between gap-4 rounded-lg bg-muted/50 p-4 md:col-span-4 sm:flex-row sm:items-center">
                  <div className="flex flex-wrap gap-6 text-sm">
                    <div>
                      <span className="text-muted-foreground">Subtotal: </span>
                      <strong>{formatCurrency(subtotal)}</strong>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Discount: </span>
                      <strong>-{formatCurrency(discountAmount)}</strong>
                    </div>
                    <div className="text-base">
                      <span className="text-muted-foreground">Total: </span>
                      <strong className="text-primary">
                        {formatCurrency(totalAmount)}
                      </strong>
                    </div>
                  </div>
                  <Button
                    type="submit"
                    disabled={cart.length === 0 || isBusy}
                    size="lg"
                  >
                    {isBusy ? "Processing..." : "Complete Sale & Issue Receipt"}
                  </Button>
                </div>
              </Form>
            </CardContent>
          </Card>
        ) : null}

        {/* Sales & Orders History */}
        <Card>
          <CardHeader>
            <CardTitle>Orders &amp; Sales History</CardTitle>
            <CardDescription>
              Filter across POS transactions and Online Storefront orders.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Form method="get" className="grid gap-3 md:grid-cols-6">
              <div className="relative md:col-span-2">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  name="q"
                  defaultValue={filters.search}
                  placeholder="Receipt # or customer..."
                  className="pl-9"
                />
              </div>
              <select
                name="orderChannel"
                defaultValue={filters.orderChannel}
                className="h-9 rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="">All Channels</option>
                <option value="ONLINE">Online Store</option>
                <option value="POS">POS Register</option>
              </select>
              <select
                name="paymentMethod"
                defaultValue={filters.paymentMethod}
                className="h-9 rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="">All Methods</option>
                <option value="CASH">Cash</option>
                <option value="CARD">Card</option>
                <option value="TRANSFER">Transfer</option>
                <option value="MOBILE">Mobile</option>
              </select>
              <Input
                name="startDate"
                type="date"
                defaultValue={filters.startDate}
              />
              <div className="flex gap-2">
                <Input
                  name="endDate"
                  type="date"
                  defaultValue={filters.endDate}
                />
                <Button type="submit" variant="secondary">
                  Filter
                </Button>
                {(filters.search ||
                  filters.orderChannel ||
                  filters.paymentMethod ||
                  filters.startDate ||
                  filters.endDate) ? (
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setSearchParams({})}
                  >
                    Reset
                  </Button>
                ) : null}
              </div>
            </Form>

            {salesHistory.length === 0 ? (
              <div className="rounded-lg border border-dashed py-10 text-center text-sm text-muted-foreground">
                No sales or orders match your filter.
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Receipt #</TableHead>
                    <TableHead>Channel</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Payment</TableHead>
                    <TableHead>Total</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead className="text-right">Receipt</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {salesHistory.map((sale) => (
                    <TableRow key={sale.id}>
                      <TableCell className="font-mono text-xs font-semibold">
                        {sale.receiptNumber}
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
                      <TableCell>
                        <p className="font-medium">{sale.customerName}</p>
                        {sale.shippingAddress ? (
                          <p className="max-w-[180px] truncate text-xs text-muted-foreground">
                            {sale.shippingAddress}
                          </p>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        {canCreate ? (
                          <Form method="post" className="flex items-center gap-1.5">
                            <input
                              type="hidden"
                              name="intent"
                              value="updateOrderStatus"
                            />
                            <input type="hidden" name="saleId" value={sale.id} />
                            <select
                              name="orderStatus"
                              defaultValue={sale.orderStatus}
                              onChange={(e) => e.currentTarget.form?.requestSubmit()}
                              className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                            >
                              <option value="PENDING">PENDING</option>
                              <option value="PROCESSING">PROCESSING</option>
                              <option value="SHIPPED">SHIPPED</option>
                              <option value="COMPLETED">COMPLETED</option>
                            </select>
                          </Form>
                        ) : (
                          <Badge variant="outline">{sale.orderStatus}</Badge>
                        )}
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
                      <TableCell className="text-right">
                        <Button asChild variant="outline" size="sm">
                          <Link to={`/admin/sales/${sale.id}`}>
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
    </AppLayout>
  );
}
