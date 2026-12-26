import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { type CartItem, type Product, getEffectivePrice, roundMoney } from '../types/store';

const STORAGE_KEY = 'dar_atheer_cart_v1';

interface CartContextValue {
  items: CartItem[];
  isOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  addToCart: (product: Product, quantity?: number) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  removeItem: (productId: string) => void;
  clearCart: () => void;
  itemCount: number;
  subtotal: number;
}

const CartContext = createContext<CartContextValue | null>(null);

function loadInitialCart(): CartItem[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CartItem =>
        item &&
        typeof item.productId === 'string' &&
        typeof item.name === 'string' &&
        typeof item.unitPrice === 'number' &&
        typeof item.quantity === 'number' &&
        item.quantity > 0
    );
  } catch {
    return [];
  }
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(loadInitialCart);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage quota issues
    }
  }, [items]);

  const addToCart = (product: Product, quantity = 1) => {
    const effectivePrice = roundMoney(getEffectivePrice(product));
    setItems((prev) => {
      const existing = prev.find((i) => i.productId === product.id);
      if (existing) {
        const nextQty = existing.quantity + quantity;
        const capped = product.stock > 0 ? Math.min(nextQty, product.stock) : nextQty;
        return prev.map((i) =>
          i.productId === product.id
            ? {
                ...i,
                name: product.name,
                imageUrl: product.images?.[0] ?? i.imageUrl,
                unitPrice: effectivePrice,
                originalPrice: product.price,
                volumeMl: product.volumeMl,
                stock: product.stock,
                quantity: capped,
              }
            : i
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          name: product.name,
          imageUrl: product.images?.[0] ?? '',
          volumeMl: product.volumeMl,
          unitPrice: effectivePrice,
          originalPrice: product.price,
          quantity: product.stock > 0 ? Math.min(quantity, product.stock) : quantity,
          stock: product.stock,
        },
      ];
    });
    setIsOpen(true);
  };

  const updateQuantity = (productId: string, quantity: number) => {
    if (quantity <= 0) {
      setItems((prev) => prev.filter((i) => i.productId !== productId));
      return;
    }
    setItems((prev) =>
      prev.map((i) => {
        if (i.productId !== productId) return i;
        const capped = i.stock > 0 ? Math.min(quantity, i.stock) : quantity;
        return { ...i, quantity: Math.min(capped, 100) };
      })
    );
  };

  const removeItem = (productId: string) => {
    setItems((prev) => prev.filter((i) => i.productId !== productId));
  };

  const clearCart = () => setItems([]);

  const itemCount = useMemo(() => items.reduce((sum, i) => sum + i.quantity, 0), [items]);
  const subtotal = useMemo(
    () => roundMoney(items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0)),
    [items]
  );

  return (
    <CartContext.Provider
      value={{
        items,
        isOpen,
        openCart: () => setIsOpen(true),
        closeCart: () => setIsOpen(false),
        addToCart,
        updateQuantity,
        removeItem,
        clearCart,
        itemCount,
        subtotal,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
