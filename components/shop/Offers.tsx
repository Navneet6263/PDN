"use client";
import { useEffect, useState } from "react";
import { BadgePercent, Copy, Check } from "lucide-react";
import { couponDiscount, type Offer } from "@/lib/orders";
import { money } from "@/lib/types";

// Listed coupons from the store, loaded once per visit.
let loaded: Promise<Offer[]> | null = null;
export function useOffers() {
  const [offers, setOffers] = useState<Offer[]>([]);
  useEffect(() => {
    loaded ??= fetch("/api/offers")
      .then((r) => (r.ok ? r.json() : []))
      .catch(() => {
        loaded = null;
        return [];
      });
    let live = true;
    void loaded.then((o) => live && setOffers(o));
    return () => {
      live = false;
    };
  }, []);
  return offers;
}

// What each offer saves on this bag, best usable offer first.
export function rankOffers(offers: Offer[], subtotal: number) {
  return offers
    .map((o) => ({
      offer: o,
      saves: couponDiscount(o, { subtotal, total: subtotal }),
      short: Math.max(0, o.minOrder - subtotal),
    }))
    .sort((a, b) => b.saves - a.saves || a.short - b.short);
}

const until = (iso: string | null) =>
  iso
    ? `Valid till ${new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`
    : "";

// Offers to tap-apply on the payment page.
export function OfferList({
  subtotal,
  disabled,
  onApply,
}: {
  subtotal: number;
  disabled: boolean;
  onApply: (code: string) => void;
}) {
  const ranked = rankOffers(useOffers(), subtotal);
  if (!ranked.length) return null;
  return (
    <div className="mt-4 border-t border-dashed border-[#d4d5d9] pt-4">
      <h3 className="mb-3 text-xs font-bold uppercase tracking-wide text-[#535766]">
        Available offers
      </h3>
      <ul className="space-y-2.5">
        {ranked.map(({ offer: o, saves, short }) => (
          <li
            key={o.code}
            className={`flex items-start gap-3 rounded-lg border p-3 ${short ? "border-[#eceef2] bg-[#fafbfc]" : "border-[#ffd3de] bg-[#fff8fa]"}`}
          >
            <span className="min-w-0 flex-1">
              <span className="inline-block rounded border border-dashed border-[#ff3f6c] px-2 py-0.5 font-mono text-xs font-bold tracking-wide text-[#c62f57]">
                {o.code}
              </span>
              {o.description && (
                <span className="mt-1.5 block text-xs text-[#535766]">
                  {o.description}
                </span>
              )}
              <span
                className={`mt-1 block text-xs font-semibold ${short ? "text-[#7b8190]" : "text-[#03a685]"}`}
              >
                {short
                  ? `Add ${money(short)} more to unlock`
                  : `You save ${money(saves)}`}
                {o.endsAt && (
                  <span className="font-normal text-[#94969f]">
                    {" "}
                    · {until(o.endsAt)}
                  </span>
                )}
              </span>
            </span>
            <button
              type="button"
              disabled={disabled || short > 0}
              onClick={() => onApply(o.code)}
              aria-label={`Apply coupon ${o.code}`}
              className="shrink-0 rounded-md px-2 py-1 text-xs font-bold text-[#ff3f6c] hover:bg-[#ffeef2] disabled:text-[#b5bac4] disabled:hover:bg-transparent"
            >
              Apply
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Best-offer teaser in the bag summary; codes are applied at payment.
export function BagOffers({ subtotal }: { subtotal: number }) {
  const ranked = rankOffers(useOffers(), subtotal);
  const [copied, setCopied] = useState("");
  if (!ranked.length) return null;
  const best = ranked[0];
  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(code);
    } catch {
      setCopied("");
    }
  }
  return (
    <div className="rounded-xl border border-[#ffd3de] bg-white p-4">
      <p className="flex items-center gap-2 text-sm font-bold">
        <BadgePercent size={17} aria-hidden className="text-[#ff3f6c]" />
        {ranked.length} {ranked.length === 1 ? "offer" : "offers"} available
      </p>
      <p className="mt-2 text-xs leading-5 text-[#535766]">
        {best.short
          ? `Add ${money(best.short)} more and use `
          : `Save ${money(best.saves)} with `}
        <button
          type="button"
          onClick={() => void copy(best.offer.code)}
          className="inline-flex items-center gap-1 rounded border border-dashed border-[#ff3f6c] px-1.5 font-mono font-bold text-[#c62f57]"
        >
          {best.offer.code}
          {copied === best.offer.code ? (
            <Check size={11} aria-hidden />
          ) : (
            <Copy size={11} aria-hidden />
          )}
        </button>{" "}
        {best.short ? "to unlock it." : "at payment."}
      </p>
      <p aria-live="polite" className="sr-only">
        {copied ? `${copied} copied` : ""}
      </p>
      {ranked.length > 1 && (
        <p className="mt-1.5 text-[11px] text-[#7b8190]">
          See all offers on the payment step.
        </p>
      )}
    </div>
  );
}
