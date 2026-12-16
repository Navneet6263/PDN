"use client";
import { useEffect, useState } from "react";
import { History } from "lucide-react";
import { clearRecent, readRecent, RECENT_CHANGED } from "@/lib/recently-viewed";
import { useProducts } from "@/lib/use-products";
import ProductCard from "../ProductCard";
import { SectionTitle } from "../ProductRail";

// "Recently viewed" row from this browser's history. Renders nothing until
// the shopper has opened at least one other product.
export default function RecentlyViewed({
  exclude,
  title = "Recently viewed",
}: {
  exclude?: string;
  title?: string;
}) {
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => {
    const sync = () => setIds(readRecent());
    sync();
    window.addEventListener(RECENT_CHANGED, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(RECENT_CHANGED, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  const { products } = useProducts(ids.filter((id) => id !== exclude));
  if (!products?.length) return null;
  return (
    <section aria-label={title} className="py-10 md:py-12">
      <div className="shell">
        <SectionTitle eyebrow="Picked up where you left off" title={title} />
        <div className="-mx-1 grid auto-cols-[42%] grid-flow-col gap-3 overflow-x-auto px-1 pb-4 [scrollbar-width:thin] sm:auto-cols-[28%] lg:auto-cols-[19%] xl:auto-cols-[16%]">
          {products.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
        <button
          type="button"
          onClick={clearRecent}
          className="mt-1 inline-flex items-center gap-1.5 rounded text-xs font-semibold text-[#7a6573] underline-offset-2 hover:text-[#ff3f6c] hover:underline"
        >
          <History size={13} aria-hidden />
          Clear history
        </button>
      </div>
    </section>
  );
}
