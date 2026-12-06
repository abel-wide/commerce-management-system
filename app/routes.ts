import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/dashboard.tsx"),
  route("login", "routes/login.tsx"),
  route("logout", "routes/logout.tsx"),
  route("products", "routes/products.tsx"),
  route("inventory", "routes/inventory.tsx"),
  route("sales", "routes/sales.tsx"),
  route("sales/:id", "routes/sales.$id.tsx"),
  route("users", "routes/users.tsx"),
  route("reports", "routes/reports.tsx"),
  route("about", "routes/about.tsx"),
] satisfies RouteConfig;
