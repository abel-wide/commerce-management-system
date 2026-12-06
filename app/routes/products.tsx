import * as React from "react";
import { Form, useActionData, useNavigation, useSearchParams } from "react-router";
import {
  FolderPlus,
  PackagePlus,
  Pencil,
  Search,
  Trash2,
} from "lucide-react";
import type { Route } from "./+types/products";
import { AppLayout } from "~/components/layout/AppLayout";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "~/components/ui/alert-dialog";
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
import { Textarea } from "~/components/ui/textarea";
import { useToast } from "~/components/ui/toast";
import { formatCurrency, formatDateTime } from "~/lib/utils";
import { categorySchema, productSchema } from "~/schemas/product.schema";
import { requireAuthenticatedUser } from "~/services/auth.server";
import { getBusinessProfile } from "~/services/commerce.server";
import { toSafeErrorMessage } from "~/services/errors.server";
import {
  createCategory,
  createProduct,
  deleteProduct,
  listCategories,
  listProducts,
  updateProduct,
} from "~/services/product.server";
import { hasPermission } from "~/lib/permissions";
import { requirePermission } from "~/services/rbac.server";
import type { ProductDTO } from "~/types/commerce";

export async function loader({ request }: Route.LoaderArgs) {
  const user = await requireAuthenticatedUser(request);
  requirePermission(user, "products:read");
  const business = getBusinessProfile();

  const url = new URL(request.url);
  const search = url.searchParams.get("q") ?? "";
  const categoryIdParam = Number(url.searchParams.get("categoryId") ?? "0");
  const stockStatusRaw = url.searchParams.get("stockStatus") ?? "all";
  const stockStatus = ["all", "low", "out", "in_stock"].includes(stockStatusRaw)
    ? (stockStatusRaw as "all" | "low" | "out" | "in_stock")
    : "all";

  const [categories, products] = await Promise.all([
    listCategories(),
    listProducts({
      search,
      categoryId: categoryIdParam > 0 ? categoryIdParam : undefined,
      stockStatus,
    }),
  ]);

  return {
    user,
    businessName: business.name,
    categories,
    products,
    filters: { search, categoryId: categoryIdParam, stockStatus },
  };
}

export async function action({ request }: Route.ActionArgs) {
  const user = await requireAuthenticatedUser(request);
  const formData = await request.formData();
  const intent = String(formData.get("intent") ?? "");

  try {
    if (intent === "createCategory") {
      requirePermission(user, "products:write");
      const parsed = categorySchema.safeParse({
        name: formData.get("name"),
        description: formData.get("description"),
      });
      if (!parsed.success) {
        return {
          ok: false,
          message: parsed.error.issues[0]?.message ?? "Invalid category data.",
        };
      }
      await createCategory(parsed.data);
      return { ok: true, message: "Category created successfully." };
    }

    if (intent === "createProduct" || intent === "updateProduct") {
      requirePermission(user, "products:write");
      const parsed = productSchema.safeParse({
        sku: formData.get("sku"),
        name: formData.get("name"),
        description: formData.get("description"),
        categoryId: formData.get("categoryId"),
        purchasePrice: formData.get("purchasePrice"),
        sellingPrice: formData.get("sellingPrice"),
        quantity: formData.get("quantity"),
        lowStockThreshold: formData.get("lowStockThreshold"),
        imageUrl: formData.get("imageUrl"),
        isActive: formData.get("isActive") !== "false",
      });

      if (!parsed.success) {
        return {
          ok: false,
          message: parsed.error.issues[0]?.message ?? "Invalid product data.",
        };
      }

      if (intent === "createProduct") {
        await createProduct(parsed.data, user.id);
        return { ok: true, message: "Product added to catalog." };
      }

      const productId = Number(formData.get("productId"));
      if (!Number.isInteger(productId) || productId <= 0) {
        return { ok: false, message: "Invalid product ID." };
      }
      await updateProduct(productId, parsed.data);
      return { ok: true, message: "Product updated successfully." };
    }

    if (intent === "deleteProduct") {
      requirePermission(user, "products:delete");
      const productId = Number(formData.get("productId"));
      if (!Number.isInteger(productId) || productId <= 0) {
        return { ok: false, message: "Invalid product ID." };
      }
      await deleteProduct(productId);
      return { ok: true, message: "Product removed successfully." };
    }

    return { ok: false, message: "Unsupported action." };
  } catch (error) {
    return { ok: false, message: toSafeErrorMessage(error) };
  }
}

export default function ProductsPage({ loaderData }: Route.ComponentProps) {
  const { user, businessName, categories, products, filters } = loaderData;
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const [, setSearchParams] = useSearchParams();
  const { notify } = useToast();

  const [productDialogOpen, setProductDialogOpen] = React.useState(false);
  const [categoryDialogOpen, setCategoryDialogOpen] = React.useState(false);
  const [editingProduct, setEditingProduct] = React.useState<ProductDTO | null>(
    null
  );

  const canWrite = hasPermission(user, "products:write");
  const canDelete = hasPermission(user, "products:delete");
  const isBusy = navigation.state === "submitting";

  React.useEffect(() => {
    if (!actionData) return;
    notify({
      type: actionData.ok ? "success" : "error",
      title: actionData.ok ? "Success" : "Action Failed",
      description: actionData.message,
    });
    if (actionData.ok) {
      setProductDialogOpen(false);
      setCategoryDialogOpen(false);
      setEditingProduct(null);
    }
  }, [actionData, notify]);

  function openCreateModal(): void {
    setEditingProduct(null);
    setProductDialogOpen(true);
  }

  function openEditModal(product: ProductDTO): void {
    setEditingProduct(product);
    setProductDialogOpen(true);
  }

  return (
    <AppLayout user={user} businessName={businessName}>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              Product Management
            </h1>
            <p className="text-sm text-muted-foreground">
              Maintain your product catalog, pricing, categories, and stock thresholds.
            </p>
          </div>
          {canWrite ? (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setCategoryDialogOpen(true)}
              >
                <FolderPlus className="h-4 w-4" />
                Add Category
              </Button>
              <Button type="button" onClick={openCreateModal}>
                <PackagePlus className="h-4 w-4" />
                Add Product
              </Button>
            </div>
          ) : null}
        </div>

        {/* Search & Filters */}
        <Card>
          <CardContent className="pt-6">
            <Form method="get" className="grid gap-3 md:grid-cols-4">
              <div className="relative md:col-span-2">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  name="q"
                  defaultValue={filters.search}
                  placeholder="Search by product name, SKU, or description..."
                  className="pl-9"
                />
              </div>

              <select
                name="categoryId"
                defaultValue={String(filters.categoryId)}
                className="h-9 rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="0">All Categories</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name} ({cat.productCount})
                  </option>
                ))}
              </select>

              <div className="flex gap-2">
                <select
                  name="stockStatus"
                  defaultValue={filters.stockStatus}
                  className="h-9 flex-1 rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="all">All Stock</option>
                  <option value="in_stock">Healthy Stock</option>
                  <option value="low">Low Stock</option>
                  <option value="out">Out of Stock</option>
                </select>
                <Button type="submit" variant="secondary">
                  Filter
                </Button>
                {(filters.search ||
                  filters.categoryId > 0 ||
                  filters.stockStatus !== "all") ? (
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
          </CardContent>
        </Card>

        {/* Products Table */}
        <Card>
          <CardHeader>
            <CardTitle>Catalog ({products.length})</CardTitle>
            <CardDescription>
              All prices are validated server-side before saving.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {products.length === 0 ? (
              <div className="rounded-lg border border-dashed py-12 text-center text-sm text-muted-foreground">
                No products match your current filter criteria.
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Purchase</TableHead>
                    <TableHead>Selling</TableHead>
                    <TableHead>Stock</TableHead>
                    <TableHead>Created</TableHead>
                    {(canWrite || canDelete) ? (
                      <TableHead className="text-right">Actions</TableHead>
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
                        <TableCell>
                          <div className="flex items-center gap-3">
                            {product.imageUrl ? (
                              <img
                                src={product.imageUrl}
                                alt={product.name}
                                className="h-10 w-10 rounded-md border object-cover"
                              />
                            ) : (
                              <div className="flex h-10 w-10 items-center justify-center rounded-md border bg-muted text-xs font-semibold text-muted-foreground">
                                {product.sku.slice(0, 3)}
                              </div>
                            )}
                            <div>
                              <p className="font-medium">{product.name}</p>
                              <p className="text-xs text-muted-foreground">
                                ID #{product.id} · SKU: {product.sku}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">{product.categoryName}</Badge>
                        </TableCell>
                        <TableCell>{formatCurrency(product.purchasePrice)}</TableCell>
                        <TableCell className="font-semibold">
                          {formatCurrency(product.sellingPrice)}
                        </TableCell>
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
                            {product.quantity} units
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {formatDateTime(product.createdAt)}
                        </TableCell>
                        {(canWrite || canDelete) ? (
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1.5">
                              {canWrite ? (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => openEditModal(product)}
                                  aria-label={`Edit ${product.name}`}
                                >
                                  <Pencil className="h-4 w-4" />
                                </Button>
                              ) : null}

                              {canDelete ? (
                                <AlertDialog>
                                  <AlertDialogTrigger asChild>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      aria-label={`Delete ${product.name}`}
                                    >
                                      <Trash2 className="h-4 w-4 text-destructive" />
                                    </Button>
                                  </AlertDialogTrigger>
                                  <AlertDialogContent>
                                    <AlertDialogHeader>
                                      <AlertDialogTitle>
                                        Delete "{product.name}"?
                                      </AlertDialogTitle>
                                      <AlertDialogDescription>
                                        This permanently removes the product from
                                        the catalog. Products referenced by past
                                        sales cannot be deleted.
                                      </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                      <AlertDialogCancel />
                                      <Form method="post">
                                        <input
                                          type="hidden"
                                          name="intent"
                                          value="deleteProduct"
                                        />
                                        <input
                                          type="hidden"
                                          name="productId"
                                          value={product.id}
                                        />
                                        <AlertDialogAction />
                                      </Form>
                                    </AlertDialogFooter>
                                  </AlertDialogContent>
                                </AlertDialog>
                              ) : null}
                            </div>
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
      </div>

      {/* Add / Edit Product Dialog */}
      <Dialog open={productDialogOpen} onOpenChange={setProductDialogOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {editingProduct ? "Update Product" : "Add New Product"}
            </DialogTitle>
            <DialogDescription>
              {editingProduct
                ? "Modify product metadata and pricing. Stock adjustments are logged on the Inventory page."
                : "Enter product specifications and initial stock."}
            </DialogDescription>
          </DialogHeader>
          <Form method="post" className="space-y-4">
            <input
              type="hidden"
              name="intent"
              value={editingProduct ? "updateProduct" : "createProduct"}
            />
            {editingProduct ? (
              <input type="hidden" name="productId" value={editingProduct.id} />
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="sku">SKU</Label>
                <Input
                  id="sku"
                  name="sku"
                  required
                  defaultValue={editingProduct?.sku ?? ""}
                  placeholder="ELC-1003"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="categoryId">Category</Label>
                <select
                  id="categoryId"
                  name="categoryId"
                  required
                  defaultValue={
                    editingProduct?.categoryId ?? categories[0]?.id ?? ""
                  }
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="name">Product Name</Label>
              <Input
                id="name"
                name="name"
                required
                defaultValue={editingProduct?.name ?? ""}
                placeholder="Wireless Barcode Scanner"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                name="description"
                defaultValue={editingProduct?.description ?? ""}
                placeholder="Key features, specs, or packaging details"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="purchasePrice">Purchase Price ($)</Label>
                <Input
                  id="purchasePrice"
                  name="purchasePrice"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  defaultValue={editingProduct?.purchasePrice ?? ""}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sellingPrice">Selling Price ($)</Label>
                <Input
                  id="sellingPrice"
                  name="sellingPrice"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  defaultValue={editingProduct?.sellingPrice ?? ""}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="quantity">
                  {editingProduct ? "Current Quantity (read-only)" : "Initial Quantity"}
                </Label>
                <Input
                  id="quantity"
                  name="quantity"
                  type="number"
                  min="0"
                  required
                  readOnly={Boolean(editingProduct)}
                  defaultValue={editingProduct?.quantity ?? 0}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="lowStockThreshold">Low Stock Alert Threshold</Label>
                <Input
                  id="lowStockThreshold"
                  name="lowStockThreshold"
                  type="number"
                  min="0"
                  required
                  defaultValue={editingProduct?.lowStockThreshold ?? 10}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="imageUrl">Product Image URL (optional)</Label>
              <Input
                id="imageUrl"
                name="imageUrl"
                type="url"
                defaultValue={editingProduct?.imageUrl ?? ""}
                placeholder="https://example.com/product.jpg"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setProductDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isBusy}>
                {isBusy
                  ? "Saving..."
                  : editingProduct
                    ? "Save Changes"
                    : "Create Product"}
              </Button>
            </DialogFooter>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Add Category Dialog */}
      <Dialog open={categoryDialogOpen} onOpenChange={setCategoryDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Category</DialogTitle>
            <DialogDescription>
              Group products into clear administrative categories.
            </DialogDescription>
          </DialogHeader>
          <Form method="post" className="space-y-4">
            <input type="hidden" name="intent" value="createCategory" />
            <div className="space-y-1.5">
              <Label htmlFor="cat-name">Category Name</Label>
              <Input
                id="cat-name"
                name="name"
                required
                placeholder="Networking Gear"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cat-desc">Description</Label>
              <Textarea
                id="cat-desc"
                name="description"
                placeholder="Routers, switches, and cables"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCategoryDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isBusy}>
                {isBusy ? "Creating..." : "Create Category"}
              </Button>
            </DialogFooter>
          </Form>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
