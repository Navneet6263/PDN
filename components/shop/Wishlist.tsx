"use client";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Heart, ShoppingBag, X } from "lucide-react";
import { money, type Product } from "@/lib/types";
import { useProducts } from "@/lib/use-products";
import { useShopping } from "./ShoppingProvider";
import { useWishlist } from "./WishlistProvider";

// One saved product. Pieces with a single size move to the bag directly;
// others open a size picker first, as on Myntra.
function SavedItem({ product: p }: { product: Product }) {
  const { add, busy } = useShopping();
  const { toggle } = useWishlist();
  const sizes = p.sizes.length ? p.sizes : ["One size"];
  const [picking, setPicking] = useState(false);
  const [note, setNote] = useState("");
  const discount =
    p.originalPrice > p.price
      ? Math.round((1 - p.price / p.originalPrice) * 100)
      : 0;
  async function moveToBag(size: string) {
    setNote("");
    try {
      await add(
        { productId: p.id, size, color: p.colors[0] || "", quantity: 1 },
        { image: p.image, name: p.name, detail: size, from: null },
      );
      await toggle(p.id);
    } catch (e) {
      setNote((e as Error).message);
    }
  }
  return (
    <li className="relative flex flex-col overflow-hidden rounded-2xl border border-[#eceef2] bg-white">
      <Link
        href={`/product/${p.slug}`}
        className="relative block aspect-[3/4] bg-[#f6efeb]"
      >
        <Image
          src={p.image}
          alt={p.name}
          fill
          sizes="(max-width:640px) 50vw, (max-width:1024px) 33vw, 20vw"
          className={`object-cover object-top ${p.stock ? "" : "opacity-60 grayscale"}`}
        />
        {!p.stock && (
          <span className="absolute inset-x-0 bottom-0 bg-white/85 py-1.5 text-center text-[11px] font-bold tracking-wide text-[#535766]">
            OUT OF STOCK
          </span>
        )}
      </Link>
      <button
        type="button"
        aria-label={`Remove ${p.name} from wishlist`}
        onClick={() => toggle(p.id).catch((e: Error) => setNote(e.message))}
        className="glass-light absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full text-[#3d1f35] transition hover:text-[#ff3f6c]"
      >
        <X size={15} aria-hidden />
      </button>
      <div className="flex flex-1 flex-col px-3 pb-3 pt-2.5">
        <h2 className="truncate text-[13px] font-semibold text-[#3d1f35]">
          {p.name}
        </h2>
        <p className="mt-1 flex flex-wrap items-baseline gap-1.5 text-sm">
          <strong>{money(p.price)}</strong>
          {discount > 0 && (
            <>
              <s className="text-[11px] text-[#a996a2]">
                {money(p.originalPrice)}
              </s>
              <span className="text-[11px] font-bold text-[#ff905a]">
                ({discount}% OFF)
              </span>
            </>
          )}
        </p>
        {picking ? (
          <fieldset className="mt-3">
            <legend className="mb-2 flex w-full justify-between text-xs font-bold">
              Select size
              <button
                type="button"
                onClick={() => setPicking(false)}
                className="font-semibold text-[#7b8190] hover:text-[#282c3f]"
              >
                Cancel
              </button>
            </legend>
            <div className="flex flex-wrap gap-1.5">
              {sizes.map((s) => (
                <button
                  type="button"
                  key={s}
                  disabled={busy}
                  onClick={() => void moveToBag(s)}
                  className="min-h-9 min-w-9 rounded-lg border border-[#e3e6ec] px-2.5 text-xs font-semibold hover:border-[#ff3f6c] hover:text-[#ff3f6c] disabled:opacity-50"
                >
                  {s}
                </button>
              ))}
            </div>
          </fieldset>
        ) : (
          <button
            type="button"
            disabled={busy || !p.stock}
            onClick={() =>
              sizes.length === 1 ? void moveToBag(sizes[0]) : setPicking(true)
            }
            className="mt-auto flex items-center justify-center gap-1.5 border-t border-[#eceef2] pt-3 text-xs font-bold uppercase tracking-wide text-[#ff3f6c] disabled:text-[#a3a7b2]"
          >
            <ShoppingBag size={14} aria-hidden />
            {p.stock ? "Move to bag" : "Sold out"}
          </button>
        )}
        {note && (
          <p role="alert" className="mt-2 text-xs text-red-700">
            {note}
          </p>
        )}
      </div>
    </li>
  );
}

export default function Wishlist() {
  const { ids, ready } = useWishlist();
  const { customer } = useShopping();
  const { products, error } = useProducts(ready ? ids : []);
  return (
    <>
      <div className="mb-6 flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-2xl font-extrabold text-[#282c3f]">
          My wishlist{" "}
          {ready && (
            <span className="text-base font-normal text-[#7b8190]">
              {ids.length} {ids.length === 1 ? "item" : "items"}
            </span>
          )}
        </h1>
        {!customer && ids.length > 0 && (
          <Link
            href="/account?next=/wishlist"
            className="text-xs font-semibold text-[#ff3f6c] hover:underline"
          >
            Log in to save it on every device
          </Link>
        )}
      </div>
      {error && (
        <p role="alert" className="mb-5 rounded-xl bg-red-50 p-4 text-sm">
          {error}
        </p>
      )}
      {!ready || (ids.length > 0 && !products) ? (
        <ul
          aria-label="Loading wishlist"
          className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
        >
          {Array.from({ length: Math.min(ids.length || 5, 10) }, (_, i) => (
            <li
              key={i}
              className="aspect-[3/5] animate-pulse rounded-2xl bg-[#f1ece9]"
            />
          ))}
        </ul>
      ) : !products?.length ? (
        <div className="rounded-3xl bg-white px-6 py-16 text-center ring-1 ring-[#f0e6ea]">
          <Heart
            size={40}
            aria-hidden
            className="mx-auto text-[#ff3f6c]"
            strokeWidth={1.5}
          />
          <h2 className="mt-4 text-lg font-bold">Your wishlist is empty</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm text-[#7b8190]">
            Tap the heart on any style to save it here and buy it later.
          </p>
          <Link href="/#catalog" className="btn-primary mt-6 inline-flex">
            Explore styles
          </Link>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {products.map((p) => (
            <SavedItem key={p.id} product={p} />
          ))}
        </ul>
      )}
    </>
  );
}
