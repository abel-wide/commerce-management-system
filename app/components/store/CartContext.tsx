import * as React from "react";
import type { ProductDTO } from "~/types/commerce";

export interface StoreCartItem {
  productId: number;
  sku: string;
  name: string;
  categoryName: string;
  unitPrice: number;
  maxStock: number;
  imageUrl: string | null;
  quantity: number;
}

interface CartContextValue {
  items: StoreCartItem[];
  totalItems: number;
  subtotal: number;
  addItem: (product: ProductDTO, quantity?: number) => boolean;
  updateQuantity: (productId: number, quantity: number) => void;
  removeItem: (productId: number) => void;
  clearCart: () => void;
}

const STORAGE_KEY = "commerce-store-cart-v1";
const CartContext = React.createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = React.useState<StoreCartItem[]>([]);
  const [hydrated, setHydrated] = React.useState(false);

  React.useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as StoreCartItem[];
        if (Array.isArray(parsed)) {
          setItems(parsed);
        }
      }
    } catch {
      // ignore invalid storage payload
    } finally {
      setHydrated(true);
    }
  }, []);

  React.useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // ignore storage quota errors
    }
  }, [items, hydrated]);

  const addItem = React.useCallback(
    (product: ProductDTO, quantity = 1): boolean => {
      if (product.quantity <= 0) {
        return false;
      }
      let added = true;
      setItems((prev) => {
        const existing = prev.find((i) => i.productId === product.id);
        if (existing) {
          const nextQty = existing.quantity + quantity;
          if (nextQty > product.quantity) {
            added = false;
            return prev;
          }
          return prev.map((i) =>
            i.productId === product.id
              ? {
                  ...i,
                  quantity: nextQty,
                  maxStock: product.quantity,
                  unitPrice: product.sellingPrice,
                }
              : i
          );
        }
        const safeQty = Math.min(quantity, product.quantity);
        return [
          ...prev,
          {
            productId: product.id,
            sku: product.sku,
            name: product.name,
            categoryName: product.categoryName,
            unitPrice: product.sellingPrice,
            maxStock: product.quantity,
            imageUrl: product.imageUrl,
            quantity: safeQty,
          },
        ];
      });
      return added;
    },
    []
  );

  const updateQuantity = React.useCallback(
    (productId: number, quantity: number) => {
      setItems((prev) =>
        prev
          .map((item) => {
            if (item.productId !== productId) return item;
            const clamped = Math.max(0, Math.min(item.maxStock, quantity));
            return { ...item, quantity: clamped };
          })
          .filter((item) => item.quantity > 0)
      );
    },
    []
  );

  const removeItem = React.useCallback((productId: number) => {
    setItems((prev) => prev.filter((item) => item.productId !== productId));
  }, []);

  const clearCart = React.useCallback(() => {
    setItems([]);
  }, []);

  const totalItems = items.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal =
    Math.round(
      items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0) * 100
    ) / 100;

  return (
    <CartContext.Provider
      value={{
        items,
        totalItems,
        subtotal,
        addItem,
        updateQuantity,
        removeItem,
        clearCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const ctx = React.useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return ctx;
}
