"use client";
import { useEffect, useState } from "react";
import { money } from "@/lib/types";
import type { Order } from "@/lib/orders";

export const lastAttemptFailed = (o: Order) =>
  o.payments?.at(-1)?.status === "failed";
export const pressable = "transition active:scale-[0.98] disabled:opacity-50";

// Unpaid online order: countdown to the 30-minute hold, retry or switch to COD.
export default function PendingPayment({
  order,
  busy,
  onRetry,
  onCod,
}: {
  order: Order;
  busy: boolean;
  onRetry: () => void;
  onCod: () => void;
}) {
  const deadline = new Date(order.placedAt).getTime() + 30 * 60000;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, deadline - now);
  const mm = String(Math.floor(left / 60000)).padStart(2, "0");
  const ss = String(Math.floor((left % 60000) / 1000)).padStart(2, "0");
  const failed = lastAttemptFailed(order);
  const reason = order.payments?.at(-1)?.failureReason;
  return (
    <section
      aria-label="Payment"
      className={`rounded-2xl border p-5 ${failed ? "border-red-200 bg-red-50 text-red-900" : "border-amber-200 bg-amber-50 text-amber-900"}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-lg font-bold">
            {failed ? "Payment failed" : "Waiting for payment confirmation"}
          </p>
          <p className="mt-1 text-sm">
            {failed
              ? `${reason ? `${reason}. ` : ""}No money was taken for this attempt. Your items are still reserved.`
              : "If you have paid, this page updates as soon as the bank confirms. Otherwise, complete the payment below."}
          </p>
        </div>
        {left > 0 && (
          <p className="shrink-0 rounded-lg bg-white/70 px-3 py-2 text-center text-xs">
            Items held for
            <span className="block font-mono text-xl font-bold tabular-nums">
              {mm}:{ss}
            </span>
          </p>
        )}
      </div>
      {left > 0 ? (
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            disabled={busy}
            onClick={onRetry}
            className={`rounded-md bg-[#ff3f6c] px-6 py-3 text-sm font-bold text-white hover:bg-[#e93761] ${pressable}`}
          >
            {failed ? "Retry payment" : "Pay"} {money(order.total)}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onCod}
            className={`rounded-md border border-current bg-white px-5 py-3 text-sm font-bold hover:bg-white/70 ${pressable}`}
          >
            Pay on delivery instead
          </button>
        </div>
      ) : (
        <p className="mt-3 text-sm font-semibold">
          Time is up. This order will be cancelled and the items released.
        </p>
      )}
    </section>
  );
}
