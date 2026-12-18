import { Form, useSearchParams } from "react-router";
import { Search } from "lucide-react";
import type { Route } from "./+types/shop";
import { ProductCard } from "~/components/store/ProductCard";
import { StoreLayout } from "~/components/store/StoreLayout";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { getOptionalUser } from "~/services/auth.server";
import { getBusinessProfile } from "~/services/commerce.server";
import { listCategories, listProducts } from "~/services/product.server";

export async function loader({ request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const search = url.searchParams.get("q") ?? "";
  const categoryIdParam = Number(url.searchParams.get("categoryId") ?? "0");
  const sort = url.searchParams.get("sort") ?? "newest";

  const [user, categories, rawProducts] = await Promise.all([
    getOptionalUser(request),
    listCategories(),
    listProducts({
      search,
      categoryId: categoryIdParam > 0 ? categoryIdParam : undefined,
    }),
  ]);

  const products = [...rawProducts];
  if (sort === "price_asc") {
    products.sort((a, b) => a.sellingPrice - b.sellingPrice);
  } else if (sort === "price_desc") {
    products.sort((a, b) => b.sellingPrice - a.sellingPrice);
  }

  const business = getBusinessProfile();
  return {
    user,
    business,
    categories,
    products,
    filters: { search, categoryId: categoryIdParam, sort },
  };
}

export default function ShopCatalogPage({ loaderData }: Route.ComponentProps) {
  const { user, business, categories, products, filters } = loaderData;
  const [, setSearchParams] = useSearchParams();

  return (
    <StoreLayout user={user} business={business} searchQuery={filters.search}>
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">All Products</h1>
            <p className="text-sm text-muted-foreground">
              Showing {products.length} products across {categories.length}{" "}
              categories.
            </p>
          </div>
        </div>

        {/* Search & Filter Bar */}
        <Form
          method="get"
          className="grid gap-3 rounded-xl border bg-card p-4 md:grid-cols-4"
        >
          <div className="relative md:col-span-2">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              name="q"
              defaultValue={filters.search}
              placeholder="Search products by name, SKU, or keyword..."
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
              name="sort"
              defaultValue={filters.sort}
              className="h-9 flex-1 rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="newest">Newest</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
            </select>
            <Button type="submit">Apply</Button>
            {(filters.search ||
              filters.categoryId > 0 ||
              filters.sort !== "newest") ? (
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

        {/* Product Grid */}
        {products.length === 0 ? (
          <div className="rounded-xl border border-dashed py-16 text-center text-sm text-muted-foreground">
            No products match your search criteria. Try clearing your filters.
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </div>
    </StoreLayout>
  );
}
