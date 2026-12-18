import * as React from "react";
import { Link, useNavigate } from "react-router";
import {
  ArrowLeft,
  CheckCircle2,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Truck,
} from "lucide-react";
import type { Route } from "./+types/shop.$id";
import { useCart } from "~/components/store/CartContext";
import { ProductCard } from "~/components/store/ProductCard";
import { StoreLayout } from "~/components/store/StoreLayout";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { useToast } from "~/components/ui/toast";
import { formatCurrency } from "~/lib/utils";
import { getOptionalUser } from "~/services/auth.server";
import { getBusinessProfile } from "~/services/commerce.server";
import { getProductById, listProducts } from "~/services/product.server";

export async function loader({ request, params }: Route.LoaderArgs) {
  const productId = Number(params.id);
  if (!Number.isInteger(productId) || productId <= 0) {
    throw new Response("Invalid product ID", { status: 400 });
  }

  const [user, product, allProducts] = await Promise.all([
    getOptionalUser(request),
    getProductById(productId),
    listProducts(),
  ]);
  const business = getBusinessProfile();

  const relatedProducts = allProducts
    .filter((p) => p.id !== product.id && p.categoryId === product.categoryId)
    .slice(0, 4);

  return { user, business, product, relatedProducts };
}

export default function ProductDetailsPage({
  loaderData,
}: Route.ComponentProps) {
  const { user, business, product, relatedProducts } = loaderData;
  const { addItem } = useCart();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [qty, setQty] = React.useState(1);

  const outOfStock = product.quantity <= 0;

  function handleAddToCart(redirectToCheckout = false): void {
    const ok = addItem(product, qty);
    if (!ok) {
      notify({
        type: "error",
        title: "Insufficient Stock",
        description: `Only ${product.quantity} units available.`,
      });
      return;
    }
    notify({
      type: "success",
      title: "Added to Cart",
      description: `${qty} × ${product.name} added to cart.`,
    });
    if (redirectToCheckout) {
      navigate("/checkout");
    }
  }

  return (
    <StoreLayout user={user} business={business}>
      <div className="mx-auto max-w-7xl space-y-12 px-4 py-8 sm:px-6 lg:px-8">
        <Button asChild variant="ghost" size="sm">
          <Link to="/shop">
            <ArrowLeft className="h-4 w-4" />
            Back to Products
          </Link>
        </Button>

        {/* Product Detail Split */}
        <div className="grid gap-10 lg:grid-cols-2">
          <div className="overflow-hidden rounded-2xl border bg-card">
            {product.imageUrl ? (
              <img
                src={product.imageUrl}
                alt={product.name}
                className="aspect-square w-full object-cover"
              />
            ) : (
              <div className="flex aspect-square items-center justify-center bg-muted text-xl font-bold text-muted-foreground">
                {product.sku}
              </div>
            )}
          </div>

          <div className="flex flex-col justify-center space-y-6">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">{product.categoryName}</Badge>
                <span className="font-mono text-xs text-muted-foreground">
                  SKU: {product.sku}
                </span>
              </div>
              <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                {product.name}
              </h1>
            </div>

            <div className="flex items-center gap-4">
              <span className="text-3xl font-bold text-primary">
                {formatCurrency(product.sellingPrice)}
              </span>
              {outOfStock ? (
                <Badge variant="destructive">Out of Stock</Badge>
              ) : (
                <Badge variant="success">
                  <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                  {product.quantity} units in stock
                </Badge>
              )}
            </div>

            <p className="leading-relaxed text-muted-foreground">
              {product.description ??
                "High-quality commercial product ready for immediate dispatch."}
            </p>

            {/* Quantity & CTA */}
            <div className="space-y-4 border-t pt-6">
              <div className="flex items-center gap-4">
                <span className="text-sm font-medium">Quantity</span>
                <div className="inline-flex items-center rounded-lg border bg-card">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={qty <= 1 || outOfStock}
                    onClick={() => setQty((q) => Math.max(1, q - 1))}
                  >
                    <Minus className="h-4 w-4" />
                  </Button>
                  <span className="w-10 text-center text-sm font-semibold">
                    {qty}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={qty >= product.quantity || outOfStock}
                    onClick={() =>
                      setQty((q) => Math.min(product.quantity, q + 1))
                    }
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row">
                <Button
                  type="button"
                  size="lg"
                  className="flex-1"
                  disabled={outOfStock}
                  onClick={() => handleAddToCart(false)}
                >
                  <ShoppingBag className="h-4 w-4" />
                  Add to Cart
                </Button>
                <Button
                  type="button"
                  size="lg"
                  variant="secondary"
                  className="flex-1"
                  disabled={outOfStock}
                  onClick={() => handleAddToCart(true)}
                >
                  Buy Now
                </Button>
              </div>
            </div>

            <div className="grid gap-3 rounded-xl border bg-muted/40 p-4 text-xs text-muted-foreground sm:grid-cols-2">
              <div className="flex items-center gap-2">
                <Truck className="h-4 w-4 text-primary" />
                <span>Same-day processing &amp; tracked dispatch</span>
              </div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-primary" />
                <span>Official receipt &amp; warranty coverage</span>
              </div>
            </div>
          </div>
        </div>

        {/* Related Products (Herschel style "You might also like") */}
        {relatedProducts.length > 0 ? (
          <section className="border-t pt-10">
            <h2 className="mb-6 text-xl font-bold tracking-tight">
              You Might Also Like
            </h2>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {relatedProducts.map((item) => (
                <ProductCard key={item.id} product={item} />
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </StoreLayout>
  );
}
