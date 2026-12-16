"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShoppingBag, Zap } from "lucide-react";
import { money, type Product } from "@/lib/types";
import { fitSummary, sizeChartFor } from "@/lib/size-guide";
import { itemKey } from "@/lib/shopping";
import { recordView } from "@/lib/recently-viewed";
import { useShopping } from "./ShoppingProvider";
import SizeGuide from "./SizeGuide";
import WishlistButton from "./WishlistButton";
// Start the add-to-bag flight from the product photo when it is on screen,
// otherwise from the button the shopper just pressed.
function flightStart() {
  const photo = document
    .querySelector("[data-product-image]")
    ?.getBoundingClientRect();
  if (photo && photo.bottom > 80 && photo.top < window.innerHeight - 80)
    return photo;
  return (
    (document.activeElement as HTMLElement | null)?.getBoundingClientRect() ??
    null
  );
}
export default function ProductPurchase({ product: p }: { product: Product }) {
  const { add, items, customer, ready, busy, error } = useShopping();
  const router = useRouter();
  const [buying, setBuying] = useState(false);
  useEffect(() => recordView(p.id), [p.id]);
  // Units left for a size/colour; products without SKU data fall back to
  // the product total.
  const left = (s: string, c: string) =>
    p.variants
      ? (p.variants.find(
          (v) => v.size === (s === "One size" ? "" : s) && v.color === c,
        )?.available ?? 0)
      : p.stock;
  const [size, setSize] = useState(
    p.sizes.length === 1 ? p.sizes[0] : p.sizes.length ? "" : "One size",
  );
  // Open on a colour that is in stock when the first one is not.
  const [color, setColor] = useState(
      p.colors.find((c) =>
        (p.sizes.length ? p.sizes : ["One size"]).some((s) => left(s, c) > 0),
      ) ||
        p.colors[0] ||
        "",
    ),
    [note, setNote] = useState(""),
    [added, setAdded] = useState(false);
  const sizeLeft = size ? left(size, color) : null;
  const soldOut = !p.stock || sizeLeft === 0;
  const soldOutLabel = !p.stock ? "Out of stock" : "Sold out in this size";
  const chart = sizeChartFor(p.sizes);
  const fit = chart?.find((r) => r.size === size);
  const chooseSize = (s: string) => {
    setSize(s);
    setNote("");
    setAdded(false);
  };
  function needSize() {
    if (size) return false;
    setNote("Please select your size first.");
    document
      .getElementById("purchase")
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
    return true;
  }
  // Buy now: put this piece in the bag (once) and go straight to checkout,
  // through sign-in for guests (their bag is kept).
  async function buyNow() {
    if (needSize()) return;
    const line = { productId: p.id, size, color, quantity: 1 };
    setBuying(true);
    try {
      if (!items.some((i) => itemKey(i) === itemKey(line))) await add(line);
      router.push(customer ? "/checkout" : "/account?next=/checkout");
    } catch (e) {
      setNote((e as Error).message);
      setBuying(false);
    }
  }
  async function addToBag() {
    if (needSize()) return;
    try {
      await add(
        { productId: p.id, size, color, quantity: 1 },
        {
          image: p.image,
          name: p.name,
          detail: [size, color].filter(Boolean).join(" · "),
          from: flightStart(),
        },
      );
      setAdded(true);
      setNote("");
    } catch (e) {
      setNote((e as Error).message);
    }
  }
  return (
    <section
      id="purchase"
      className="my-7 scroll-mt-44 space-y-5 rounded-2xl border border-[#e9ebef] bg-white p-5 sm:p-6"
    >
      <fieldset>
        <legend className="mb-3 text-sm font-bold">Select size</legend>
        <div className="flex flex-wrap gap-2">
          {(p.sizes.length ? p.sizes : ["One size"]).map((s) => {
            const gone = left(s, color) === 0;
            return (
              <button
                type="button"
                key={s}
                aria-pressed={s === size}
                aria-label={gone ? `${s}, sold out` : undefined}
                disabled={gone && s !== size}
                onClick={() => chooseSize(s)}
                className={`min-h-12 min-w-12 rounded-xl border px-4 text-sm transition-all active:scale-95 disabled:cursor-not-allowed ${s === size ? "border-[#282c3f] bg-[#282c3f] font-semibold text-white shadow-sm" : gone ? "border-dashed border-[#e3e6ec] bg-[#f8f9fb] text-[#b4b8c2] line-through" : "border-[#e3e6ec] bg-white text-[#4b5262] hover:border-[#282c3f]"}`}
              >
                {s}
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex items-start justify-between gap-3">
          <p
            aria-live="polite"
            className="min-h-4 text-xs leading-5 text-[#6b7281]"
          >
            {sizeLeft === 0
              ? `Size ${size} is sold out${p.colors.length > 1 ? " in this colour" : ""}. Pick another size.`
              : fit
                ? `Size ${fit.size}: ${fitSummary(fit)}`
                : chart
                  ? "Not sure? Open the size guide for body measurements."
                  : p.sizes[0] === "Free Size"
                    ? "Free size: one size fits most."
                    : ""}
          </p>
          {chart && (
            <div className="-mr-2 -mt-1 shrink-0">
              <SizeGuide rows={chart} selected={size} onSelect={chooseSize} />
            </div>
          )}
        </div>
      </fieldset>
      {p.colors.length > 0 && (
        <fieldset>
          <legend className="mb-3 text-sm font-bold">
            Colour: <span className="font-normal text-[#535766]">{color}</span>
          </legend>
          <div className="flex flex-wrap gap-2">
            {p.colors.map((c) => (
              <button
                type="button"
                key={c}
                aria-pressed={c === color}
                onClick={() => {
                  setColor(c);
                  setAdded(false);
                  setNote("");
                }}
                className={`min-h-10 rounded-full border px-4 text-sm transition-colors ${c === color ? "border-[#ff3f6c] bg-[#fff0f3] font-semibold text-[#c62f57]" : "border-[#e3e6ec] bg-white text-[#6b7281] hover:bg-[#f8f9fb]"}`}
              >
                {c}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {added ? (
          <Link
            href="/cart"
            className="flex items-center justify-center gap-2 rounded-lg bg-[#282c3f] px-6 py-4 text-sm font-bold text-white"
          >
            <ShoppingBag size={16} /> Go to bag →
          </Link>
        ) : (
          <button
            disabled={!ready || busy || buying || soldOut}
            onClick={() => void addToBag()}
            className="flex items-center justify-center gap-2 rounded-lg bg-[#ff3f6c] px-6 py-4 text-sm font-bold text-white transition active:scale-[.98] disabled:opacity-50"
          >
            <ShoppingBag size={16} />
            {soldOut ? soldOutLabel : busy ? "Adding..." : "Add to bag"}
          </button>
        )}
        {!soldOut && (
          <button
            disabled={!ready || busy || buying}
            onClick={() => void buyNow()}
            className="flex items-center justify-center gap-2 rounded-lg bg-[#282c3f] px-6 py-4 text-sm font-bold text-white transition active:scale-[.98] disabled:opacity-50"
          >
            <Zap size={16} aria-hidden />
            {buying ? "Opening checkout..." : "Buy now"}
          </button>
        )}
        <WishlistButton
          productId={p.id}
          name={p.name}
          variant="full"
          className="sm:col-span-2"
        />
      </div>
      {sizeLeft !== null && sizeLeft > 0 && sizeLeft <= 3 && (
        <p className="text-xs font-semibold text-[#c62f57]">
          Hurry, only {sizeLeft} left
          {size === "One size" ? "" : ` in size ${size}`}
        </p>
      )}
      {(note || error) && (
        <p role="status" className="text-sm">
          {note || error}
        </p>
      )}
      {/* Mobile: price and the bag button stay in thumb reach while scrolling. */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-2 border-t bg-white px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_#0000000f] lg:hidden">
        <div className="min-w-0 shrink-0 pr-1">
          <p className="text-base font-bold leading-tight">{money(p.price)}</p>
          <p className="max-w-16 truncate text-[11px] text-gray-500">
            {size ? `Size ${size}` : "Pick size"}
          </p>
        </div>
        <WishlistButton
          productId={p.id}
          name={p.name}
          className="!h-12 !w-12 shrink-0 border border-[#e3e6ec]"
        />
        {added ? (
          <Link
            href="/cart"
            className="flex min-h-12 flex-1 items-center justify-center rounded-md bg-[#282c3f] px-2 text-xs font-bold uppercase tracking-wide text-white"
          >
            Go to bag →
          </Link>
        ) : (
          <button
            disabled={!ready || busy || buying || soldOut}
            onClick={() => void addToBag()}
            className="flex min-h-12 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md bg-[#ff3f6c] px-2 text-xs font-bold uppercase tracking-wide text-white disabled:opacity-50"
          >
            <ShoppingBag
              size={15}
              aria-hidden
              className="hidden min-[400px]:block"
            />
            {soldOut ? "Sold out" : busy ? "Adding..." : "Add to bag"}
          </button>
        )}
        {!soldOut && (
          <button
            disabled={!ready || busy || buying}
            onClick={() => void buyNow()}
            className="min-h-12 flex-1 whitespace-nowrap rounded-md bg-[#282c3f] px-2 text-xs font-bold uppercase tracking-wide text-white disabled:opacity-50"
          >
            {buying ? "..." : "Buy now"}
          </button>
        )}
      </div>
      <div className="flex justify-between text-xs">
        <Link href="/cart" className="font-bold text-[#ff3f6c]">
          View bag →
        </Link>
        <a href="#reviews" className="underline">
          Ratings & photo reviews
        </a>
      </div>
    </section>
  );
}
