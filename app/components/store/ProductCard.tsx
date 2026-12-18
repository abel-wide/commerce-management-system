import { Link } from "react-router";
import { ShoppingCart } from "lucide-react";
import { useCart } from "~/components/store/CartContext";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { useToast } from "~/components/ui/toast";
import { formatCurrency } from "~/lib/utils";
import type { ProductDTO } from "~/types/commerce";

interface ProductCardProps {
  product: ProductDTO;
  featured?: boolean;
}

/**
 * Storefront product card inspired by modern retail grids with photo stage,
 * stock/featured badges, pricing, and instant Add-to-Cart action.
 */
export function ProductCard({ product, featured = false }: ProductCardProps) {
  const { addItem } = useCart();
  const { notify } = useToast();

  const outOfStock = product.quantity <= 0;
  const lowStock = !outOfStock && product.quantity <= product.lowStockThreshold;

  function handleAdd(): void {
    const ok = addItem(product, 1);
    if (!ok) {
      notify({
        type: "error",
        title: "Stock Limit Reached",
        description: `Only ${product.quantity} units available for ${product.name}.`,
      });
      return;
    }
    notify({
      type: "success",
      title: "Added to Cart",
      description: `${product.name} has been added to your shopping cart.`,
    });
  }

  return (
    <div className="group flex flex-col overflow-hidden rounded-xl border bg-card transition-all hover:-translate-y-0.5 hover:shadow-md">
      <Link
        to={`/shop/${product.id}`}
        className="relative aspect-[4/3] w-full overflow-hidden bg-muted"
      >
        {product.imageUrl ? (
          <img
            src={product.imageUrl}
            alt={product.name}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-sm font-semibold text-muted-foreground">
            {product.sku}
          </div>
        )}

        <div className="absolute left-3 top-3 flex gap-1.5">
          {featured ? (
            <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">
              Featured
            </Badge>
          ) : null}
          {outOfStock ? (
            <Badge variant="destructive">Out of Stock</Badge>
          ) : lowStock ? (
            <Badge variant="warning">Only {product.quantity} left</Badge>
          ) : null}
        </div>
      </Link>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-center justify-between gap-2">
          <Badge variant="outline" className="text-[11px]">
            {product.categoryName}
          </Badge>
          <span className="font-mono text-[11px] text-muted-foreground">
            {product.sku}
          </span>
        </div>

        <Link
          to={`/shop/${product.id}`}
          className="mt-2 line-clamp-1 text-base font-semibold hover:text-primary"
        >
          {product.name}
        </Link>

        <p className="mt-1 line-clamp-2 flex-1 text-xs text-muted-foreground">
          {product.description ?? "Quality retail item ready for immediate dispatch."}
        </p>

        <div className="mt-4 flex items-center justify-between gap-3 border-t pt-3">
          <span className="text-lg font-bold text-foreground">
            {formatCurrency(product.sellingPrice)}
          </span>
          <Button
            type="button"
            size="sm"
            disabled={outOfStock}
            onClick={handleAdd}
          >
            <ShoppingCart className="h-3.5 w-3.5" />
            {outOfStock ? "Sold Out" : "Add to Cart"}
          </Button>
        </div>
      </div>
    </div>
  );
}
