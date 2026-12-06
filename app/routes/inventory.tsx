import * as React from "react";
import { Form, useActionData, useNavigation } from "react-router";
import { AlertTriangle, ArrowDownUp, Boxes, History } from "lucide-react";
import type { Route } from "./+types/inventory";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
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
import { formatCurrency, formatDateTime } from "~/lib/utils";
import { inventoryAdjustmentSchema } from "~/schemas/inventory.schema";
import { requireAuthenticatedUser } from "~/services/auth.server";
import { getBusinessProfile } from "~/services/commerce.server";
import { toSafeErrorMessage } from "~/services/errors.server";
import {
  adjustInventory,
  getLowStockProducts,
  listInventoryMovements,
} from "~/services/inventory.server";
import { listProducts } from "~/services/product.server";
import { hasPermission } from "~/lib/permissions";
import { requirePermission } from "~/services/rbac.server";
import type { ProductDTO } from "~/types/commerce";

export async function loader({ request }: Route.LoaderArgs) {
  const user = await requireAuthenticatedUser(request);
  requirePermission(user, "inventory:read");
  const business = getBusinessProfile();

  const [products, lowStockProducts, movements] = await Promise.all([
    listProducts(),
    getLowStockProducts(),
    listInventoryMovements(100),
  ]);

  return {
    user,
    businessName: business.name,
    products,
    lowStockProducts,
    movements,
  };
}

export async function action({ request }: Route.ActionArgs) {
  const user = await requireAuthenticatedUser(request);
  requirePermission(user, "inventory:adjust");

  const formData = await request.formData();
  const parsed = inventoryAdjustmentSchema.safeParse({
    productId: formData.get("productId"),
    movementType: formData.get("movementType"),
    quantity: formData.get("quantity"),
    reason: formData.get("reason"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Invalid inventory adjustment.",
    };
  }

  try {
    const result = await adjustInventory(parsed.data, user.id);
    return {
      ok: true,
      message: `Stock updated from ${result.previousQuantity} to ${result.newQuantity} units.`,
    };
  } catch (error) {
    return { ok: false, message: toSafeErrorMessage(error) };
  }
}

export default function InventoryPage({ loaderData }: Route.ComponentProps) {
  const { user, businessName, products, lowStockProducts, movements } =
    loaderData;
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const { notify } = useToast();

  const [selectedProduct, setSelectedProduct] =
    React.useState<ProductDTO | null>(null);
  const [dialogOpen, setDialogOpen] = React.useState(false);

  const canAdjust = hasPermission(user, "inventory:adjust");
  const isBusy = navigation.state === "submitting";

  React.useEffect(() => {
    if (!actionData) return;
    notify({
      type: actionData.ok ? "success" : "error",
      title: actionData.ok ? "Stock Updated" : "Adjustment Error",
      description: actionData.message,
    });
    if (actionData.ok) {
      setDialogOpen(false);
      setSelectedProduct(null);
    }
  }, [actionData, notify]);

  function openAdjustment(product: ProductDTO): void {
    setSelectedProduct(product);
    setDialogOpen(true);
  }

  return (
    <AppLayout user={user} businessName={businessName}>
      <div className="space-y-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              Inventory Management
            </h1>
            <p className="text-sm text-muted-foreground">
              Monitor stock levels, handle low-stock alerts, and audit all stock movements.
            </p>
          </div>
          {lowStockProducts.length > 0 ? (
            <Badge variant="warning" className="w-fit px-3 py-1 text-xs">
              <AlertTriangle className="mr-1.5 h-3.5 w-3.5" />
              {lowStockProducts.length} Low Stock Alerts
            </Badge>
          ) : null}
        </div>

        {/* Low Stock Alert Strip */}
        {lowStockProducts.length > 0 ? (
          <Card className="border-amber-500/40 bg-amber-500/5">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <AlertTriangle className="h-4 w-4 text-amber-500" />
                Products Requiring Restock
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {lowStockProducts.map((product) => (
                <div
                  key={product.id}
                  className="flex items-center justify-between rounded-lg border bg-card p-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">
                      {product.name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Stock: {product.quantity} / Threshold:{" "}
                      {product.lowStockThreshold}
                    </p>
                  </div>
                  {canAdjust ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => openAdjustment(product)}
                    >
                      Restock
                    </Button>
                  ) : null}
                </div>
              ))}
            </CardContent>
          </Card>
        ) : null}

        {/* Current Stock Levels */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Boxes className="h-5 w-5 text-primary" />
              Stock Monitoring
            </CardTitle>
            <CardDescription>
              Live stock quantities across all active catalog items.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {products.length === 0 ? (
              <div className="py-10 text-center text-sm text-muted-foreground">
                No products found. Add products first to manage inventory.
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>SKU</TableHead>
                    <TableHead>Product</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Available</TableHead>
                    <TableHead>Threshold</TableHead>
                    <TableHead>Stock Value</TableHead>
                    {canAdjust ? (
                      <TableHead className="text-right">Action</TableHead>
                    ) : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {products.map((product) => {
                    const isOut = product.quantity === 0;
                    const isLow =
                      !isOut && product.quantity <= product.lowStockThreshold;
                    return (
                      <TableRow key={product.id}>
                        <TableCell className="font-mono text-xs">
                          {product.sku}
                        </TableCell>
                        <TableCell className="font-medium">
                          {product.name}
                        </TableCell>
                        <TableCell>{product.categoryName}</TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              isOut
                                ? "destructive"
                                : isLow
                                  ? "warning"
                                  : "success"
                            }
                          >
                            {product.quantity}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {product.lowStockThreshold}
                        </TableCell>
                        <TableCell>
                          {formatCurrency(
                            product.quantity * product.sellingPrice
                          )}
                        </TableCell>
                        {canAdjust ? (
                          <TableCell className="text-right">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => openAdjustment(product)}
                            >
                              <ArrowDownUp className="h-3.5 w-3.5" />
                              Adjust
                            </Button>
                          </TableCell>
                        ) : null}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        {/* Movement Audit Log */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <History className="h-5 w-5 text-primary" />
              Inventory Movement History
            </CardTitle>
            <CardDescription>
              Immutable audit trail of stock-ins, stock-outs, physical counts, and sales.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {movements.length === 0 ? (
              <div className="py-10 text-center text-sm text-muted-foreground">
                No inventory movements recorded yet.
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Product</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Change</TableHead>
                    <TableHead>Before → After</TableHead>
                    <TableHead>Reason</TableHead>
                    <TableHead>Operator</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {movements.map((mv) => (
                    <TableRow key={mv.id}>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDateTime(mv.createdAt)}
                      </TableCell>
                      <TableCell>
                        <p className="font-medium">{mv.productName}</p>
                        <p className="text-xs text-muted-foreground">
                          {mv.productSku}
                        </p>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            mv.movementType === "IN"
                              ? "success"
                              : mv.movementType === "SALE" ||
                                  mv.movementType === "OUT"
                                ? "warning"
                                : "secondary"
                          }
                        >
                          {mv.movementType}
                        </Badge>
                      </TableCell>
                      <TableCell
                        className={
                          mv.quantityChange >= 0
                            ? "font-semibold text-emerald-600 dark:text-emerald-400"
                            : "font-semibold text-destructive"
                        }
                      >
                        {mv.quantityChange >= 0
                          ? `+${mv.quantityChange}`
                          : mv.quantityChange}
                      </TableCell>
                      <TableCell className="text-sm">
                        {mv.previousQuantity} → {mv.newQuantity}
                      </TableCell>
                      <TableCell className="max-w-xs truncate text-sm">
                        {mv.reason}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {mv.userName}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Adjust Stock Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Adjust Stock Quantity</DialogTitle>
            <DialogDescription>
              {selectedProduct
                ? `${selectedProduct.name} (Current stock: ${selectedProduct.quantity} units)`
                : "Update stock quantity"}
            </DialogDescription>
          </DialogHeader>
          {selectedProduct ? (
            <Form method="post" className="space-y-4">
              <input
                type="hidden"
                name="productId"
                value={selectedProduct.id}
              />

              <div className="space-y-1.5">
                <Label htmlFor="movementType">Adjustment Type</Label>
                <select
                  id="movementType"
                  name="movementType"
                  defaultValue="IN"
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="IN">Stock In (+ Add units)</option>
                  <option value="OUT">Stock Out (- Remove units)</option>
                  <option value="ADJUSTMENT">
                    Physical Count (= Set exact quantity)
                  </option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="qty-input">Quantity</Label>
                <Input
                  id="qty-input"
                  name="quantity"
                  type="number"
                  min="0"
                  required
                  defaultValue={1}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="reason">Reason / Reference</Label>
                <Input
                  id="reason"
                  name="reason"
                  required
                  placeholder="Supplier delivery #PO-402 or damaged unit removal"
                />
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDialogOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={isBusy}>
                  {isBusy ? "Updating..." : "Confirm Adjustment"}
                </Button>
              </DialogFooter>
            </Form>
          ) : null}
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
