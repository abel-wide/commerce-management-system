import { Link } from "react-router";
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import type { Route } from "./+types/cart";
import { useCart } from "~/components/store/CartContext";
import { StoreLayout } from "~/components/store/StoreLayout";
import { Button } from "~/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import { formatCurrency } from "~/lib/utils";
import { getOptionalUser } from "~/services/auth.server";
import { getBusinessProfile } from "~/services/commerce.server";

export async function loader({ request }: Route.LoaderArgs) {
  const user = await getOptionalUser(request);
  const business = getBusinessProfile();
  return { user, business };
}

export default function ShoppingCartPage({ loaderData }: Route.ComponentProps) {
  const { user, business } = loaderData;
  const { items, subtotal, totalItems, updateQuantity, removeItem, clearCart } =
    useCart();

  return (
    <StoreLayout user={user} business={business}>
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Shopping Cart</h1>
            <p className="text-sm text-muted-foreground">
              {totalItems} {totalItems === 1 ? "item" : "items"} currently in
              your cart
            </p>
          </div>
          {items.length > 0 ? (
            <Button type="button" variant="ghost" size="sm" onClick={clearCart}>
              Clear Cart
            </Button>
          ) : null}
        </div>

        {items.length === 0 ? (
          <Card className="py-16 text-center">
            <CardContent className="flex flex-col items-center space-y-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted">
                <ShoppingBag className="h-8 w-8 text-muted-foreground" />
              </div>
              <div className="space-y-1">
                <h2 className="text-xl font-semibold">Your cart is empty</h2>
                <p className="text-sm text-muted-foreground">
                  Browse our catalog to add electronics, footwear, and office
                  essentials.
                </p>
              </div>
              <Button asChild>
                <Link to="/shop">Browse Products</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="space-y-4 lg:col-span-2">
              {items.map((item) => (
                <Card key={item.productId}>
                  <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
                    <Link to={`/shop/${item.productId}`} className="shrink-0">
                      {item.imageUrl ? (
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          className="h-24 w-24 rounded-lg border object-cover"
                        />
                      ) : (
                        <div className="flex h-24 w-24 items-center justify-center rounded-lg bg-muted text-xs font-semibold">
                          {item.sku}
                        </div>
                      )}
                    </Link>

                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-muted-foreground">
                        {item.categoryName} · {item.sku}
                      </p>
                      <Link
                        to={`/shop/${item.productId}`}
                        className="font-semibold hover:text-primary"
                      >
                        {item.name}
                      </Link>
                      <p className="mt-1 text-sm font-medium text-primary">
                        {formatCurrency(item.unitPrice)} each
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-4 sm:justify-end">
                      <div className="inline-flex items-center rounded-md border">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() =>
                            updateQuantity(item.productId, item.quantity - 1)
                          }
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </Button>
                        <span className="w-8 text-center text-sm font-medium">
                          {item.quantity}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={item.quantity >= item.maxStock}
                          onClick={() =>
                            updateQuantity(item.productId, item.quantity + 1)
                          }
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </Button>
                      </div>

                      <div className="w-24 text-right font-bold">
                        {formatCurrency(item.unitPrice * item.quantity)}
                      </div>

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => removeItem(item.productId)}
                        aria-label={`Remove ${item.name}`}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>

            <Card className="h-fit">
              <CardHeader>
                <CardTitle>Order Summary</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">
                    Items ({totalItems})
                  </span>
                  <span>{formatCurrency(subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Shipping</span>
                  <span className="font-medium text-emerald-600 dark:text-emerald-400">
                    Free
                  </span>
                </div>
                <div className="flex justify-between border-t pt-3 text-base font-bold">
                  <span>Estimated Total</span>
                  <span className="text-primary">
                    {formatCurrency(subtotal)}
                  </span>
                </div>
              </CardContent>
              <CardFooter className="flex-col gap-2">
                <Button asChild className="w-full" size="lg">
                  <Link to="/checkout">
                    Proceed to Checkout
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
                <Button asChild variant="outline" className="w-full">
                  <Link to="/shop">Continue Shopping</Link>
                </Button>
              </CardFooter>
            </Card>
          </div>
        )}
      </div>
    </StoreLayout>
  );
}
