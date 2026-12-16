"use client";
import { useEffect, useState } from "react";
import type { Product } from "./types";

// Products already loaded in this visit, so removing a wishlist item or
// revisiting a page does not show a loading state again.
const cache = new Map<string, Product | null>();
const pick = (ids: string[]) => ids.flatMap((id) => cache.get(id) ?? []);

// Live products by id, in the order given. Unpublished or deleted products
// are left out. `products` is null while loading.
export function useProducts(ids: string[]) {
  const key = ids.join(",");
  const [, setVersion] = useState(0);
  const [error, setError] = useState("");
  const missing = ids.filter((id) => !cache.has(id));
  const wanted = missing.join(",");
  useEffect(() => {
    if (!wanted) return;
    const controller = new AbortController();
    fetch(`/api/products?ids=${encodeURIComponent(wanted)}`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("Unable to load products.");
        const rows: Product[] = await response.json();
        const found = new Map(rows.map((p) => [p.id, p]));
        for (const id of wanted.split(","))
          cache.set(id, found.get(id) ?? null);
        setError("");
        setVersion((v) => v + 1);
      })
      .catch((e: Error) => {
        if (e.name !== "AbortError") setError(e.message);
      });
    return () => controller.abort();
  }, [wanted]);
  return {
    products: missing.length && !error ? null : pick(key ? ids : []),
    error,
  };
}
