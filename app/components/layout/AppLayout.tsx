import * as React from "react";
import { Form, Link, NavLink, useNavigation } from "react-router";
import {
  BarChart3,
  Boxes,
  Building2,
  ExternalLink,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Moon,
  Package,
  ShoppingCart,
  Store,
  Sun,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";
import type { AuthenticatedUser, PermissionCode } from "~/types/commerce";

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: PermissionCode;
}

const NAV_ITEMS: NavItem[] = [
  { to: "/admin", label: "Dashboard", icon: LayoutDashboard, permission: "dashboard:view" },
  { to: "/admin/products", label: "Products", icon: Package, permission: "products:read" },
  { to: "/admin/inventory", label: "Inventory", icon: Boxes, permission: "inventory:read" },
  { to: "/admin/sales", label: "Orders & POS", icon: ShoppingCart, permission: "sales:read" },
  { to: "/admin/customers", label: "Customers", icon: UserCheck, permission: "users:read" },
  { to: "/admin/users", label: "Staff & RBAC", icon: Users, permission: "users:read" },
  { to: "/admin/reports", label: "Reports", icon: BarChart3, permission: "reports:view" },
  { to: "/admin/about", label: "About Commerce", icon: Building2 },
];

interface AppLayoutProps {
  user: AuthenticatedUser;
  businessName: string;
  children: React.ReactNode;
}

/**
 * Responsive Admin Dashboard shell (InRetail + Ecomora inspired) with sidebar navigation,
 * top bar, Storefront switcher, light/dark mode toggle, and role-aware links.
 */
export function AppLayout({ user, businessName, children }: AppLayoutProps) {
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [darkMode, setDarkMode] = React.useState(false);
  const navigation = useNavigation();
  const isNavigating = navigation.state !== "idle";

  React.useEffect(() => {
    const isDark = document.documentElement.classList.contains("dark");
    setDarkMode(isDark);
  }, []);

  function toggleTheme(): void {
    const root = document.documentElement;
    const next = !darkMode;
    if (next) {
      root.classList.add("dark");
      localStorage.setItem("commerce-theme", "dark");
    } else {
      root.classList.remove("dark");
      localStorage.setItem("commerce-theme", "light");
    }
    setDarkMode(next);
  }

  const visibleNav = NAV_ITEMS.filter((item) => {
    if (!item.permission) return true;
    if (user.roles.includes("ADMIN")) return true;
    return user.permissions.includes(item.permission);
  });

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center gap-2.5 border-b px-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
          <Store className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-bold tracking-tight">
            {businessName}
          </p>
          <p className="text-xs text-muted-foreground">Admin Console</p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 p-3">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/admin"}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="space-y-3 border-t p-4">
        <Button asChild variant="outline" size="sm" className="w-full">
          <Link to="/">
            <ExternalLink className="h-3.5 w-3.5" />
            View Customer Storefront
          </Link>
        </Button>

        <div className="rounded-lg bg-muted/60 p-3">
          <p className="truncate text-sm font-semibold">{user.name}</p>
          <p className="truncate text-xs text-muted-foreground">{user.email}</p>
          <div className="mt-2 flex flex-wrap gap-1">
            {user.roles.map((role) => (
              <Badge key={role} variant="secondary" className="text-[10px]">
                {role}
              </Badge>
            ))}
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Mobile Sidebar Overlay */}
      {mobileOpen ? (
        <div className="no-print fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-50 w-72 border-r bg-card">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 rounded-md p-1.5 text-muted-foreground hover:bg-muted cursor-pointer"
              aria-label="Close navigation"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      ) : null}

      {/* Desktop Sidebar */}
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-64 border-r bg-card lg:block">
        {sidebarContent}
      </aside>

      {/* Main Content Column */}
      <div className="flex min-h-screen flex-col lg:pl-64">
        <header className="no-print sticky top-0 z-20 flex h-16 items-center justify-between border-b bg-card/90 px-4 backdrop-blur-sm sm:px-6">
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </Button>
            {isNavigating ? (
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
                <span>Loading...</span>
              </div>
            ) : (
              <span className="hidden text-sm font-medium text-muted-foreground sm:inline">
                Operations &amp; Commerce Administration
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
              <Link to="/">
                <Store className="h-4 w-4 text-primary" />
                Storefront
              </Link>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              title={darkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
            >
              {darkMode ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </Button>

            <Form method="post" action="/logout">
              <Button type="submit" variant="outline" size="sm">
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">Logout</span>
              </Button>
            </Form>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
