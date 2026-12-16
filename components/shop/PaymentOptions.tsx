"use client";
import { useState, type ReactNode } from "react";
import { TicketPercent } from "lucide-react";
import type { CouponRule } from "@/lib/orders";
import { OfferList } from "./Offers";

// One selectable payment mode: radio, title, detail and optional extras.
export function MethodCard(props: {
  selected: boolean;
  disabled?: boolean;
  onSelect: () => void;
  title: ReactNode;
  detail: ReactNode;
  children?: ReactNode;
}) {
  return (
    <label
      className={`block rounded-2xl border-2 bg-white p-4 transition-all sm:p-5 ${props.disabled ? "opacity-60" : "cursor-pointer hover:border-[#ff3f6c]/50"} ${props.selected ? "border-[#ff3f6c] shadow-[0_6px_20px_#ff3f6c1a]" : "border-[#eaeaec]"}`}
    >
      <span className="flex items-start gap-3">
        <input
          type="radio"
          name="method"
          disabled={props.disabled}
          checked={props.selected}
          onChange={props.onSelect}
          className="mt-1 h-4 w-4 shrink-0 accent-[#ff3f6c]"
        />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2 font-bold">
            {props.title}
          </span>
          <span className="mt-1 block text-xs text-gray-500">
            {props.detail}
          </span>
          {props.children}
        </span>
      </span>
    </label>
  );
}

// Coupon entry with the store's listed offers, or the applied coupon with a
// Remove link. `onApply` throws with a readable message for a bad code.
export function CouponBox({
  coupon,
  subtotal,
  disabled,
  onApply,
  onRemove,
}: {
  coupon: CouponRule | null;
  subtotal: number;
  disabled: boolean;
  onApply: (code: string) => Promise<void>;
  onRemove: () => void;
}) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [applying, setApplying] = useState(false);
  async function apply(value = code) {
    setApplying(true);
    setError("");
    try {
      await onApply(value);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setApplying(false);
    }
  }
  return (
    <div className="rounded-xl border border-dashed border-[#d4d5d9] p-4">
      {coupon ? (
        <div className="flex items-center justify-between gap-3 text-sm">
          <span>
            <span className="flex items-center gap-2 font-bold">
              <TicketPercent size={16} aria-hidden className="text-[#03a685]" />
              {coupon.code} applied
            </span>
            {coupon.description && (
              <span className="mt-1 block text-xs text-gray-500">
                {coupon.description}
              </span>
            )}
          </span>
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              setCode("");
              onRemove();
            }}
            className="rounded px-1 text-xs font-bold text-[#ff3f6c] hover:underline"
          >
            Remove
          </button>
        </div>
      ) : (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (code.trim()) void apply();
          }}
        >
          <input
            aria-label="Coupon code"
            placeholder="Coupon code"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            maxLength={40}
            className="min-w-0 flex-1 rounded-md border p-2.5 text-base uppercase transition focus:border-[#ff3f6c] sm:text-sm"
          />
          <button
            disabled={applying || !code.trim()}
            className="rounded-md border border-[#ff3f6c] px-4 text-sm font-bold text-[#ff3f6c] transition hover:bg-[#fff3f5] active:scale-[0.98]"
          >
            {applying ? "..." : "Apply"}
          </button>
        </form>
      )}
      {!coupon && (
        <OfferList
          subtotal={subtotal}
          disabled={disabled || applying}
          onApply={(value) => {
            setCode(value);
            void apply(value);
          }}
        />
      )}
      {error && (
        <p role="alert" className="mt-2 text-xs text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
