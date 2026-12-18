import * as React from "react";
import { Form, Link, NavLink } from "react-router";
import {
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PackageCheck,
  Search,
  ShoppingBag,
  Store,
  Sun,
  User,
  X,
} from "lucide-react";
import { useCart } from "~/components/store/CartContext";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { isStaffUser } from "~/lib/permissions";
import { cn } from "~/lib/utils";
import type { AuthenticatedUser, BusinessProfile } from "~/types/commerce";

interface StoreLayoutProps {
  user: AuthenticatedUser | null;
  business: BusinessProfile;
  searchQuery?: string;
  children: React.ReactNode;
}

/**
 * Customer-facing storefront shell with sticky search bar, navigation,
 * live shopping cart badge, account controls, and business footer.
 */
export function StoreLayout({
  user,
  business,
  searchQuery = "",
  children,
}: StoreLayoutProps) {
  const { totalItems } = useCart();
  const [darkMode, setDarkMode] = React.useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  React.useEffect(() => {
    setDarkMode(document.documentElement.classList.contains("dark"));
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

  const staff = user ? isStaffUser(user) : false;

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      {/* Top Announcement Bar */}
      <div className="no-print border-b bg-foreground px-4 py-1.5 text-center text-xs text-background">
        <span>
          Welcome to <strong>{business.name}</strong> · Fast delivery &amp;
          secure checkout · {business.phone}
        </span>
      </div>

      {/* Main Sticky Store Header */}
      <header className="no-print sticky top-0 z-30 border-b bg-card/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-6">
            <Link to="/" className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
                <Store className="h-5 w-5" />
              </div>
              <span className="text-lg font-bold tracking-tight">
                {business.name.split(" ")[0]}
                <span className="text-primary">Shop</span>
              </span>
            </Link>

            <nav className="hidden items-center gap-1 md:flex">
              <NavLink
                to="/"
                end
                className={({ isActive }) =>
                  cn(
                    "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                    isActive
                      ? "bg-accent text-primary"
                      : "text-muted-foreground hover:text-foreground"
                  )
                }
              >
                Home
              </NavLink>
              <NavLink
                to="/shop"
                className={({ isActive }) =>
                  cn(
                    "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                    isActive
                      ? "bg-accent text-primary"
                      : "text-muted-foreground hover:text-foreground"
                  )
                }
              >
                Products
              </NavLink>
              {user ? (
                <NavLink
                  to="/orders"
                  className={({ isActive }) =>
                    cn(
                      "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                      isActive
                        ? "bg-accent text-primary"
                        : "text-muted-foreground hover:text-foreground"
                    )
                  }
                >
                  My Orders
                </NavLink>
              ) : null}
            </nav>
          </div>

          {/* Search Bar */}
          <Form
            method="get"
            action="/shop"
            className="hidden max-w-md flex-1 lg:flex"
          >
            <div className="relative w-full">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                name="q"
                defaultValue={searchQuery}
                placeholder="Search electronics, footwear, office gear..."
                className="rounded-full bg-muted/60 pl-9 pr-4"
              />
            </div>
          </Form>

          {/* Actions */}
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              aria-label="Toggle theme"
            >
              {darkMode ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </Button>

            <Button asChild variant="outline" size="sm" className="relative">
              <Link to="/cart">
                <ShoppingBag className="h-4 w-4" />
                <span className="hidden sm:inline">Cart</span>
                {totalItems > 0 ? (
                  <Badge className="ml-0.5 h-5 min-w-5 justify-center rounded-full px-1.5 text-[10px]">
                    {totalItems}
                  </Badge>
                ) : null}
              </Link>
            </Button>

            {user ? (
              <div className="hidden items-center gap-2 sm:flex">
                {staff ? (
                  <Button asChild variant="secondary" size="sm">
                    <Link to="/admin">
                      <LayoutDashboard className="h-4 w-4 text-primary" />
                      Admin Portal
                    </Link>
                  </Button>
                ) : (
                  <Button asChild variant="ghost" size="sm">
                    <Link to="/orders">
                      <PackageCheck className="h-4 w-4" />
                      {user.name.split(" ")[0]}
                    </Link>
                  </Button>
                )}
                <Form method="post" action="/logout">
                  <Button type="submit" variant="ghost" size="icon" title="Logout">
                    <LogOut className="h-4 w-4" />
                  </Button>
                </Form>
              </div>
            ) : (
              <div className="hidden items-center gap-1.5 sm:flex">
                <Button asChild variant="ghost" size="sm">
                  <Link to="/login">
                    <User className="h-4 w-4" />
                    Sign In
                  </Link>
                </Button>
                <Button asChild size="sm">
                  <Link to="/register">Register</Link>
                </Button>
              </div>
            )}

            <Button
              type="button"
              variant="outline"
              size="icon"
              className="md:hidden"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle menu"
            >
              {mobileMenuOpen ? (
                <X className="h-4 w-4" />
              ) : (
                <Menu className="h-4 w-4" />
              )}
            </Button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen ? (
          <div className="border-t bg-card p-4 md:hidden space-y-3">
            <Form method="get" action="/shop" className="flex gap-2">
              <Input
                name="q"
                defaultValue={searchQuery}
                placeholder="Search products..."
              />
              <Button type="submit" size="sm">
                Go
              </Button>
            </Form>
            <div className="flex flex-col gap-1">
              <Link
                to="/"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-md px-3 py-2 text-sm font-medium hover:bg-muted"
              >
                Home
              </Link>
              <Link
                to="/shop"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-md px-3 py-2 text-sm font-medium hover:bg-muted"
              >
                Products
              </Link>
              {user ? (
                <>
                  <Link
                    to="/orders"
                    onClick={() => setMobileMenuOpen(false)}
                    className="rounded-md px-3 py-2 text-sm font-medium hover:bg-muted"
                  >
                    My Orders
                  </Link>
                  {staff ? (
                    <Link
                      to="/admin"
                      onClick={() => setMobileMenuOpen(false)}
                      className="rounded-md px-3 py-2 text-sm font-semibold text-primary hover:bg-muted"
                    >
                      Admin Portal
                    </Link>
                  ) : null}
                  <Form method="post" action="/logout">
                    <Button
                      type="submit"
                      variant="outline"
                      size="sm"
                      className="mt-1 w-full"
                    >
                      Logout
                    </Button>
                  </Form>
                </>
              ) : (
                <div className="flex gap-2 pt-2">
                  <Button asChild variant="outline" size="sm" className="flex-1">
                    <Link to="/login">Sign In</Link>
                  </Button>
                  <Button asChild size="sm" className="flex-1">
                    <Link to="/register">Register</Link>
                  </Button>
                </div>
              )}
            </div>
          </div>
        ) : null}
      </header>

      {/* Page Body */}
      <main className="flex-1">{children}</main>

      {/* Storefront Footer */}
      <footer className="no-print mt-16 border-t bg-card">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-4 lg:px-8">
          <div className="md:col-span-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <Store className="h-4 w-4" />
              </div>
              <span className="font-bold">{business.name}</span>
            </div>
            <p className="mt-3 max-w-md text-sm text-muted-foreground">
              {business.description}
            </p>
          </div>

          <div>
            <h4 className="text-sm font-semibold">Shop</h4>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              <li>
                <Link to="/shop" className="hover:text-foreground">
                  All Products
                </Link>
              </li>
              <li>
                <Link to="/cart" className="hover:text-foreground">
                  Shopping Cart
                </Link>
              </li>
              <li>
                <Link to="/orders" className="hover:text-foreground">
                  Order History
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-foreground">
                  Account / Staff Login
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-semibold">Contact</h4>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              <li>{business.address}</li>
              <li>{business.email}</li>
              <li>{business.phone}</li>
              <li>{business.operatingHours}</li>
            </ul>
          </div>
        </div>
        <div className="border-t py-4 text-center text-xs text-muted-foreground">
          © {new Date().getFullYear()} {business.name}. Built with React Router v7
          &amp; MySQL.
        </div>
      </footer>
    </div>
  );
}
