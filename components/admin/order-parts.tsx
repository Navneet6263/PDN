import type { ComponentProps } from "react";
import Image from "next/image";
import { money } from "@/lib/types";
import type { Order } from "@/lib/orders";

const looks = {
  solid: "btn",
  outline: "btn-outline",
  danger: "btn bg-red-700 hover:bg-red-800",
  warn: "btn-outline text-red-700",
};

// Admin button: a plain button (not submit) unless `type` says otherwise.
export function Btn({
  look = "outline",
  className = "",
  ...rest
}: ComponentProps<"button"> & { look?: keyof typeof looks }) {
  const cls = `${looks[look]} rounded-lg transition active:scale-[0.98] ${className}`;
  return <button type="button" className={cls} {...rest} />;
}

// Line items with their price breakdown, as on the packing slip.
export function OrderItems({ order }: { order: Order }) {
  const totals = [
    ["Subtotal", order.subtotal],
    ["Delivery", order.shippingFee],
    ...(order.codFee ? [["COD fee", order.codFee] as const] : []),
    ...(order.discount
      ? [[`Coupon ${order.couponCode}`, -order.discount] as const]
      : []),
  ];
  return (
    <section className="panel">
      <h3 className="mb-3 text-sm font-medium">Items</h3>
      <ul className="divide-y">
        {order.items.map((i) => (
          <li key={i.id} className="flex items-center gap-3 py-3 text-sm">
            {i.image ? (
              <Image
                src={i.image}
                alt=""
                width={44}
                height={56}
                className="h-14 w-11 shrink-0 rounded object-cover"
              />
            ) : (
              <span className="h-14 w-11 shrink-0 rounded bg-cream" />
            )}
            <div className="min-w-0 flex-1">
              <p className="font-medium">{i.name}</p>
              <p className="text-xs text-muted">
                {i.size}
                {i.color ? ` · ${i.color}` : ""} · {money(i.unitPrice)} ×{" "}
                {i.quantity}
              </p>
              {i.sku && (
                <p className="font-mono text-[10px] text-muted">{i.sku}</p>
              )}
            </div>
            <p className="tabular-nums">{money(i.unitPrice * i.quantity)}</p>
          </li>
        ))}
      </ul>
      <dl className="mt-3 space-y-1 border-t pt-3 text-sm tabular-nums">
        {totals.map(([k, v]) => (
          <div key={k} className="flex justify-between text-muted">
            <dt>{k}</dt>
            <dd>{money(Number(v))}</dd>
          </div>
        ))}
        <div className="flex justify-between font-medium">
          <dt>Total</dt>
          <dd>{money(order.total)}</dd>
        </div>
      </dl>
    </section>
  );
}

// Every gateway attempt for the order, newest last, with failure reasons.
export function PaymentAttempts({ order }: { order: Order }) {
  if (!order.payments?.length)
    return <p className="text-xs text-muted">No payment attempts yet.</p>;
  return (
    <ul>
      {order.payments.map((p) => (
        <li
          key={p.id}
          className="flex justify-between gap-2 border-b py-1.5 text-xs last:border-0"
        >
          <span>
            {p.provider} · {money(p.amount)}
            {p.failureReason && (
              <span className="block text-red-700">{p.failureReason}</span>
            )}
          </span>
          <span className="capitalize text-muted">{p.status}</span>
        </li>
      ))}
    </ul>
  );
}
