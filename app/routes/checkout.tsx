import * as React from "react";
import { Form, Link, redirect, useActionData, useNavigation } from "react-router";
import { ArrowLeft, CheckCircle2, Lock, ShieldCheck } from "lucide-react";
import type { Route } from "./+types/checkout";
import { useCart } from "~/components/store/CartContext";
import { StoreLayout } from "~/components/store/StoreLayout";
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
import { Textarea } from "~/components/ui/textarea";
import { useToast } from "~/components/ui/toast";
import { formatCurrency } from "~/lib/utils";
import { customerCheckoutSchema } from "~/schemas/sales.schema";
import {
  getOptionalUser,
  requireAuthenticatedUser,
} from "~/services/auth.server";
import { getBusinessProfile } from "~/services/commerce.server";
import { toSafeErrorMessage } from "~/services/errors.server";
import { createCustomerOrder } from "~/services/sales.server";

export async function loader({ request }: Route.LoaderArgs) {
  const user = await getOptionalUser(request);
  const business = getBusinessProfile();
  return { user, business };
}

export async function action({ request }: Route.ActionArgs) {
  const user = await requireAuthenticatedUser(request);
  const formData = await request.formData();

  let parsedItems: unknown;
  try {
    parsedItems = JSON.parse(String(formData.get("itemsJson") ?? "[]"));
  } catch {
    return { error: "Invalid shopping cart payload." };
  }

  const parsed = customerCheckoutSchema.safeParse({
    customerName: formData.get("customerName"),
    shippingAddress: formData.get("shippingAddress"),
    paymentMethod: formData.get("paymentMethod"),
    notes: formData.get("notes") ?? "",
    items: parsedItems,
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Please verify checkout fields.",
    };
  }

  try {
    const order = await createCustomerOrder(parsed.data, user);
    throw redirect(`/orders/${order.id}?placed=1`);
  } catch (error) {
    if (error instanceof Response) {
      throw error;
    }
    return { error: toSafeErrorMessage(error) };
  }
}

export default function CheckoutPage({ loaderData }: Route.ComponentProps) {
  const { user, business } = loaderData;
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const { items, subtotal, totalItems } = useCart();
  const { notify } = useToast();

  const isBusy = navigation.state === "submitting";

  React.useEffect(() => {
    if (actionData?.error) {
      notify({
        type: "error",
        title: "Checkout Error",
        description: actionData.error,
      });
    }
  }, [actionData, notify]);

  return (
    <StoreLayout user={user} business={business}>
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <Button asChild variant="ghost" size="sm">
          <Link to="/cart">
            <ArrowLeft className="h-4 w-4" />
            Back to Cart
          </Link>
        </Button>

        <div>
          <h1 className="text-3xl font-bold tracking-tight">Checkout</h1>
          <p className="text-sm text-muted-foreground">
            Prices and stock availability are validated atomically before your
            order is confirmed.
          </p>
        </div>

        {items.length === 0 ? (
          <Card className="py-12 text-center">
            <CardContent className="space-y-4">
              <p className="text-muted-foreground">
                Your shopping cart is empty.
              </p>
              <Button asChild>
                <Link to="/shop">Shop Products</Link>
              </Button>
            </CardContent>
          </Card>
        ) : !user ? (
          <Card className="mx-auto max-w-lg">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Lock className="h-5 w-5 text-primary" />
                Sign In to Complete Checkout
              </CardTitle>
              <CardDescription>
                Sign in or create a free customer account to track your order
                history and printable receipts.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 sm:flex-row">
              <Button asChild className="flex-1">
                <Link to="/login?redirectTo=%2Fcheckout">Sign In</Link>
              </Button>
              <Button asChild variant="outline" className="flex-1">
                <Link to="/register?redirectTo=%2Fcheckout">
                  Create Customer Account
                </Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-6 lg:grid-cols-5">
            <Card className="lg:col-span-3">
              <CardHeader>
                <CardTitle>Delivery &amp; Payment Details</CardTitle>
                <CardDescription>
                  Signed in as <strong>{user.name}</strong> ({user.email})
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Form method="post" className="space-y-4">
                  <input
                    type="hidden"
                    name="itemsJson"
                    value={JSON.stringify(
                      items.map((i) => ({
                        productId: i.productId,
                        quantity: i.quantity,
                      }))
                    )}
                  />

                  <div className="space-y-1.5">
                    <Label htmlFor="customerName">Recipient Full Name</Label>
                    <Input
                      id="customerName"
                      name="customerName"
                      defaultValue={user.name}
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="shippingAddress">Delivery Address</Label>
                    <Textarea
                      id="shippingAddress"
                      name="shippingAddress"
                      required
                      placeholder="Street, Sub-City, Building / Apt, Phone Contact"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="paymentMethod">Payment Method</Label>
                    <select
                      id="paymentMethod"
                      name="paymentMethod"
                      defaultValue="CARD"
                      className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    >
                      <option value="CARD">Credit / Debit Card</option>
                      <option value="MOBILE">Mobile Wallet</option>
                      <option value="TRANSFER">Bank Transfer</option>
                      <option value="CASH">Cash on Delivery</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="notes">Order Notes (optional)</Label>
                    <Input
                      id="notes"
                      name="notes"
                      placeholder="Preferred delivery window..."
                    />
                  </div>

                  <Button
                    type="submit"
                    size="lg"
                    className="w-full"
                    disabled={isBusy}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {isBusy
                      ? "Placing Order..."
                      : `Place Order (${formatCurrency(subtotal)})`}
                  </Button>
                </Form>
              </CardContent>
            </Card>

            <Card className="h-fit lg:col-span-2">
              <CardHeader>
                <CardTitle>Order Summary ({totalItems})</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-3">
                  {items.map((item) => (
                    <div
                      key={item.productId}
                      className="flex items-center justify-between gap-3 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium">{item.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {item.quantity} × {formatCurrency(item.unitPrice)}
                        </p>
                      </div>
                      <span className="font-semibold">
                        {formatCurrency(item.unitPrice * item.quantity)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="space-y-2 border-t pt-3 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Subtotal</span>
                    <span>{formatCurrency(subtotal)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Delivery</span>
                    <span className="font-medium text-emerald-600 dark:text-emerald-400">
                      Free
                    </span>
                  </div>
                  <div className="flex justify-between border-t pt-2 text-base font-bold">
                    <span>Total</span>
                    <span className="text-primary">
                      {formatCurrency(subtotal)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-primary" />
                  <span>
                    Atomic server-side checkout protects stock accuracy.
                  </span>
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </StoreLayout>
  );
}
