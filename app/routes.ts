import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  // A. Customer Website (Storefront)
  index("routes/store.home.tsx"),
  route("shop", "routes/shop.tsx"),
  route("shop/:id", "routes/shop.$id.tsx"),
  route("cart", "routes/cart.tsx"),
  route("checkout", "routes/checkout.tsx"),
  route("orders", "routes/orders.tsx"),
  route("orders/:id", "routes/orders.$id.tsx"),
  route("login", "routes/login.tsx"),
  route("register", "routes/register.tsx"),
  route("logout", "routes/logout.tsx"),

  // B. Admin Dashboard & Operations Portal
  route("admin", "routes/dashboard.tsx"),
  route("admin/products", "routes/products.tsx"),
  route("admin/inventory", "routes/inventory.tsx"),
  route("admin/sales", "routes/sales.tsx"),
  route("admin/sales/:id", "routes/sales.$id.tsx"),
  route("admin/customers", "routes/customers.tsx"),
  route("admin/users", "routes/users.tsx"),
  route("admin/reports", "routes/reports.tsx"),
  route("admin/about", "routes/about.tsx"),
] satisfies RouteConfig;
