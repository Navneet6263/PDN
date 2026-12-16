"use client";
import { createContext, useContext, useEffect, useState } from "react";
import { request } from "@/lib/shopping";
import { useShopping } from "./ShoppingProvider";

const storageKey = "workari-wishlist-v1";
const LIMIT = 100;
type State = {
  ids: string[];
  ready: boolean;
  has: (productId: string) => boolean;
  // Resolves to whether the product is saved afterwards.
  toggle: (productId: string) => Promise<boolean>;
};
const Context = createContext<State | null>(null);
export const useWishlist = () => useContext(Context)!;

function readGuest(): string[] {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(storageKey) || "[]");
    return Array.isArray(ids)
      ? ids.filter((i): i is string => typeof i === "string").slice(0, LIMIT)
      : [];
  } catch {
    return [];
  }
}
const writeGuest = (ids: string[]) =>
  localStorage.setItem(storageKey, JSON.stringify(ids));

// Guests keep hearts in this browser. After sign-in they move to the account,
// so the wishlist follows the shopper to any device.
export default function WishlistProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { customer, ready: shopReady } = useShopping();
  const [ids, setIds] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!shopReady) return;
    let live = true;
    async function load() {
      const guest = readGuest();
      if (!customer) return guest;
      const saved = guest.length
        ? await request<string[]>("/customer/wishlist", { ids: guest })
        : await request<string[]>("/customer/wishlist");
      localStorage.removeItem(storageKey);
      return saved;
    }
    load().then(
      (next) => {
        if (!live) return;
        setIds(next);
        setReady(true);
      },
      // Keep the hearts we have; the next change will retry the server.
      () => live && setReady(true),
    );
    return () => {
      live = false;
    };
  }, [customer, shopReady]);

  async function toggle(productId: string) {
    const saved = ids.includes(productId);
    const optimistic = saved
      ? ids.filter((i) => i !== productId)
      : [productId, ...ids].slice(0, LIMIT);
    setIds(optimistic);
    try {
      if (!customer) writeGuest(optimistic);
      else
        setIds(
          saved
            ? await request<string[]>(
                `/customer/wishlist/${encodeURIComponent(productId)}`,
                undefined,
                "DELETE",
              )
            : await request<string[]>("/customer/wishlist", {
                ids: [productId],
              }),
        );
      return !saved;
    } catch (e) {
      setIds(ids);
      throw e;
    }
  }

  return (
    <Context.Provider
      value={{ ids, ready, has: (id) => ids.includes(id), toggle }}
    >
      {children}
    </Context.Provider>
  );
}
