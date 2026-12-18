import { Link } from "react-router";
import {
  ArrowRight,
  Flame,
  Headphones,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Truck,
  Zap,
} from "lucide-react";
import type { Route } from "./+types/store.home";
import { ProductCard } from "~/components/store/ProductCard";
import { StoreLayout } from "~/components/store/StoreLayout";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { formatCurrency } from "~/lib/utils";
import { getOptionalUser } from "~/services/auth.server";
import { getBusinessProfile } from "~/services/commerce.server";
import { listCategories, listProducts } from "~/services/product.server";

export async function loader({ request }: Route.LoaderArgs) {
  const [user, categories, products] = await Promise.all([
    getOptionalUser(request),
    listCategories(),
    listProducts(),
  ]);
  const business = getBusinessProfile();
  return { user, business, categories, products };
}

export default function StoreHomePage({ loaderData }: Route.ComponentProps) {
  const { user, business, categories, products } = loaderData;

  const heroProduct = products[0] ?? null;
  const flashDeals = products.slice(1, 4);
  const catalogGrid = products.slice(0, 8);

  return (
    <StoreLayout user={user} business={business}>
      {/* Hero Banner (N.SHOP inspired) */}
      <section className="border-b bg-gradient-to-br from-amber-50/70 via-background to-orange-50/60 dark:from-card dark:via-background dark:to-card">
        <div className="mx-auto grid max-w-7xl items-center gap-8 px-4 py-12 sm:px-6 lg:grid-cols-2 lg:px-8 lg:py-16">
          <div className="space-y-5">
            <Badge className="bg-primary/15 text-primary hover:bg-primary/15">
              <Sparkles className="mr-1.5 h-3.5 w-3.5" />
              New Season Collection · Up to 30% Value Deals
            </Badge>
            <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">
              {heroProduct
                ? heroProduct.name
                : `Welcome to ${business.name}`}
            </h1>
            <p className="max-w-xl text-base text-muted-foreground sm:text-lg">
              {heroProduct?.description ?? business.description}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button asChild size="lg">
                <Link to={heroProduct ? `/shop/${heroProduct.id}` : "/shop"}>
                  Shop Now
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <Link to="/shop">Explore All Products</Link>
              </Button>
            </div>
            {heroProduct ? (
              <p className="text-sm text-muted-foreground">
                Featured Price:{" "}
                <strong className="text-lg text-foreground">
                  {formatCurrency(heroProduct.sellingPrice)}
                </strong>{" "}
                · {heroProduct.quantity} units ready to ship
              </p>
            ) : null}
          </div>

          <div className="relative flex justify-center">
            {heroProduct?.imageUrl ? (
              <Link
                to={`/shop/${heroProduct.id}`}
                className="group relative w-full max-w-md overflow-hidden rounded-2xl border bg-card p-3 shadow-lg"
              >
                <img
                  src={heroProduct.imageUrl}
                  alt={heroProduct.name}
                  className="aspect-[4/3] w-full rounded-xl object-cover transition-transform duration-300 group-hover:scale-105"
                />
                <div className="mt-3 flex items-center justify-between px-1">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">
                      {heroProduct.categoryName}
                    </p>
                    <p className="font-semibold">{heroProduct.name}</p>
                  </div>
                  <Badge className="text-sm font-bold">
                    {formatCurrency(heroProduct.sellingPrice)}
                  </Badge>
                </div>
              </Link>
            ) : (
              <div className="flex aspect-[4/3] w-full max-w-md items-center justify-center rounded-2xl border bg-card text-muted-foreground">
                Curated Retail Catalog
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Service Value Strip */}
      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: Truck,
              title: "Free & Fast Delivery",
              desc: "Quick dispatch on orders over $100",
            },
            {
              icon: RotateCcw,
              title: "30-Day Returns",
              desc: "Hassle-free returns and exchanges",
            },
            {
              icon: ShieldCheck,
              title: "Secure Payment",
              desc: "Protected server-verified checkout",
            },
            {
              icon: Headphones,
              title: "24/7 Support",
              desc: `Reach us at ${business.phone}`,
            },
          ].map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.title}
                className="flex items-center gap-3 rounded-xl border bg-card p-4"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Icon className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold">{feat.title}</p>
                  <p className="text-xs text-muted-foreground">{feat.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Flash Deals Row */}
      {flashDeals.length > 0 ? (
        <section className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <div className="mb-5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Zap className="h-5 w-5 text-amber-500" />
              <h2 className="text-xl font-bold tracking-tight">Flash Deals</h2>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link to="/shop">
                See all <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {flashDeals.map((item) => (
              <Link
                key={item.id}
                to={`/shop/${item.id}`}
                className="flex items-center gap-4 rounded-xl border bg-card p-4 transition-shadow hover:shadow-md"
              >
                {item.imageUrl ? (
                  <img
                    src={item.imageUrl}
                    alt={item.name}
                    className="h-20 w-20 shrink-0 rounded-lg border object-cover"
                  />
                ) : (
                  <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-lg bg-muted text-xs font-bold">
                    {item.sku}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <Badge variant="warning" className="mb-1 text-[10px]">
                    Limited Stock
                  </Badge>
                  <p className="truncate font-semibold">{item.name}</p>
                  <p className="text-sm font-bold text-primary">
                    {formatCurrency(item.sellingPrice)}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {/* Categories Strip */}
      <section className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-2 text-sm font-semibold text-muted-foreground">
            Browse Categories:
          </span>
          <Button asChild variant="secondary" size="sm">
            <Link to="/shop">All ({products.length})</Link>
          </Button>
          {categories.map((cat) => (
            <Button key={cat.id} asChild variant="outline" size="sm">
              <Link to={`/shop?categoryId=${cat.id}`}>
                {cat.name} ({cat.productCount})
              </Link>
            </Button>
          ))}
        </div>
      </section>

      {/* Hot Deals & Featured Products Grid (ShopHub style) */}
      <section className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
              <Flame className="h-5 w-5 text-primary" />
              Hot Deals &amp; Featured Products
            </h2>
            <p className="text-sm text-muted-foreground">
              Live inventory synced directly with our warehouse &amp; POS.
            </p>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link to="/shop">View Full Catalog</Link>
          </Button>
        </div>

        {catalogGrid.length === 0 ? (
          <div className="rounded-xl border border-dashed py-16 text-center text-muted-foreground">
            No products available yet. Log into the Admin Dashboard to add items.
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {catalogGrid.map((product, idx) => (
              <ProductCard
                key={product.id}
                product={product}
                featured={idx < 4}
              />
            ))}
          </div>
        )}
      </section>
    </StoreLayout>
  );
}
