"use client";

import {
  createContext,
  useContext,
  useState,
  useCallback,
  ReactNode,
} from "react";
import { usePathname } from "next/navigation";

interface CartItem {
  name: string;
  quantity: number;
  price: { gross: number; net: number };
  variant: {
    sku: string;
    price: { gross: number; net: number };
    images: { url: string; variants: { url: string; width: number }[] }[];
  };
}

interface Cart {
  id: string;
  state: string;
  items: CartItem[];
  total: { gross: number; net: number; currency: string };
}

interface CartContextType {
  cart: Cart | null;
  isOpen: boolean;
  isLoading: boolean;
  addToCart: (sku: string) => Promise<void>;
  removeFromCart: (sku: string) => Promise<void>;
  updateQuantity: (sku: string, quantity: number) => Promise<void>;
  checkout: (email: string, firstName: string, lastName: string) => Promise<{ success: boolean; orderId?: string }>;
  loadingSku: string | null;
  toggleCart: () => void;
  itemCount: number;
}

const CartContext = createContext<CartContextType | null>(null);

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}

async function cartFetch(body: Record<string, unknown>): Promise<Cart> {
  const res = await fetch("/api/cart", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error ?? "Cart operation failed");
  }
  return res.json();
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [cart, setCart] = useState<Cart | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingSku, setLoadingSku] = useState<string | null>(null);
  const pathname = usePathname();

  const addToCart = useCallback(
    async (sku: string) => {
      setIsLoading(true);
      setLoadingSku(sku);
      try {
        const result = await cartFetch({
          action: "add",
          cartId: cart?.id,
          sku,
          quantity: 1,
        });
        setCart(result);
        // Don't pop the drawer when the user is already mid-checkout —
        // the checkout page renders its own live cart summary.
        if (!pathname?.startsWith("/checkout")) {
          setIsOpen(true);
        }
      } finally {
        setIsLoading(false);
        setLoadingSku(null);
      }
    },
    [cart?.id, pathname]
  );

  const removeFromCart = useCallback(
    async (sku: string) => {
      if (!cart?.id) return;
      setIsLoading(true);
      setLoadingSku(sku);
      try {
        const result = await cartFetch({
          action: "remove",
          cartId: cart.id,
          sku,
        });
        setCart(result);
      } finally {
        setIsLoading(false);
        setLoadingSku(null);
      }
    },
    [cart?.id]
  );

  const updateQuantity = useCallback(
    async (sku: string, quantity: number) => {
      if (!cart?.id) return;
      const currentItem = cart.items.find((i) => i.variant?.sku === sku);
      if (!currentItem) return;
      
      setIsLoading(true);
      setLoadingSku(sku);
      try {
        if (quantity <= 0) {
          // Remove all remaining quantity
          const result = await cartFetch({
            action: "remove",
            cartId: cart.id,
            sku,
            quantity: currentItem.quantity,
          });
          setCart(result);
        } else if (quantity > currentItem.quantity) {
          // Adding
          const result = await cartFetch({
            action: "add",
            cartId: cart.id,
            sku,
            quantity: quantity - currentItem.quantity,
          });
          setCart(result);
        } else {
          // Removing
          const result = await cartFetch({
            action: "remove",
            cartId: cart.id,
            sku,
            quantity: currentItem.quantity - quantity,
          });
          setCart(result);
        }
      } finally {
        setIsLoading(false);
        setLoadingSku(null);
      }
    },
    [cart?.id]
  );

  const toggleCart = useCallback(() => setIsOpen((o) => !o), []);

  const checkout = useCallback(
    async (email: string, firstName: string, lastName: string) => {
      if (!cart?.id) throw new Error("No cart to checkout");
      setIsLoading(true);
      try {
        const res = await fetch("/api/cart", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "checkout",
            cartId: cart.id,
            email,
            firstName,
            lastName,
          }),
        });
        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error ?? "Checkout failed");
        }
        const data = await res.json();
        // Clear the local cart after successful checkout
        setCart(null);
        return { success: true, orderId: data.orderId };
      } finally {
        setIsLoading(false);
      }
    },
    [cart?.id]
  );

  const itemCount = cart?.items?.reduce((sum, i) => sum + i.quantity, 0) ?? 0;

  return (
    <CartContext.Provider
      value={{
        cart,
        isOpen,
        isLoading,
        addToCart,
        removeFromCart,
        updateQuantity,
        checkout,
        toggleCart,
        itemCount,
        loadingSku,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}
