"use client";
import { useEffect, useState } from "react";
import { Printer, X } from "lucide-react";
import {
  paymentLabels,
  statusLabels,
  transitions,
  type Order,
  type OrderStatus,
} from "@/lib/orders";
import type { Identity } from "@/lib/store-types";
import OrderStatusBadge from "../shop/OrderStatusBadge";
import { request } from "./api";
import { ORDERS_CHANGED } from "./AdminFrame";
import { printSlip, when } from "./print-slip";
import { Btn, OrderItems, PaymentAttempts } from "./order-parts";

const actionLabels: Partial<Record<OrderStatus, string>> = {
  confirmed: "Confirm order",
  packed: "Mark packed",
  shipped: "Mark shipped",
  out_for_delivery: "Out for delivery",
  delivered: "Mark delivered",
  cancelled: "Cancel order",
  returned: "Mark returned",
};
const shipFields = [
  ["courier", "Courier", "Delhivery", "text"],
  ["trackingNumber", "Tracking number", undefined, "text"],
  ["trackingUrl", "Tracking link", "https://", "url"],
] as const;
type Shipping = Record<(typeof shipFields)[number][0], string>;
const destructive = (s: OrderStatus) => s === "cancelled" || s === "returned";

export default function OrderDrawer({
  id,
  actor,
  onClose,
  onChanged,
}: {
  id: string;
  actor: Identity;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [ship, setShip] = useState<Shipping>({
    courier: "",
    trackingNumber: "",
    trackingUrl: "",
  });
  const [confirm, setConfirm] = useState<OrderStatus | "refunded" | null>(null);
  // Returned pieces go back on sale unless they came back damaged.
  const [restock, setRestock] = useState(true);
  useEffect(() => {
    request<Order>(`/admin/orders/${id}`)
      .then((o) => {
        setOrder(o);
        const { courier, trackingNumber, trackingUrl } = o;
        setShip({ courier, trackingNumber, trackingUrl });
      })
      .catch((e) => setError(e.message));
  }, [id]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  async function run(path: string, method: string, body: object) {
    setBusy(true);
    setError("");
    try {
      const o = await request<Order>(`/admin/orders/${id}${path}`, {
        method,
        body: JSON.stringify(body),
      });
      setOrder(o);
      setConfirm(null);
      onChanged();
      window.dispatchEvent(new Event(ORDERS_CHANGED));
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  const patch = (body: object) => void run("", "PATCH", body);
  const recordPayment = (status: "paid" | "refunded", note: string) =>
    void run("/payment", "POST", { status, note });
  const canFulfil = actor.role === "admin" || actor.role === "inventory";
  const next = order
    ? transitions[order.status].filter(
        (s) => s !== "cancelled" || actor.role === "admin",
      )
    : [];
  const unpaid =
    (order?.paymentStatus === "pending" || order?.paymentStatus === "failed") &&
    order.status !== "cancelled";
  return (
    // Rendered inside a space-y list; !mt-0 cancels its sibling margin.
    <div
      className="fixed inset-0 z-50 !mt-0 flex justify-end bg-black/30 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="order-title"
        aria-busy={busy}
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-2xl flex-col overflow-y-auto bg-[#fbfaf7] shadow-2xl"
      >
        <header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b bg-white px-4 py-4 sm:px-6">
          <div className="min-w-0">
            <p className="eyebrow text-muted">Order</p>
            <h2 id="order-title" className="truncate text-xl font-medium">
              {order?.number || "Loading…"}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {order && (
              <Btn
                onClick={() => printSlip(order)}
                aria-label="Print packing slip"
              >
                <Printer size={15} aria-hidden /> Slip
              </Btn>
            )}
            <Btn
              autoFocus
              onClick={onClose}
              aria-label="Close order"
              className="border-0 px-3"
            >
              <X size={18} aria-hidden />
            </Btn>
          </div>
        </header>
        {error && (
          <p
            role="alert"
            className="mx-4 mt-5 rounded-lg bg-red-50 p-3 text-sm text-red-700 sm:mx-6"
          >
            {error}
          </p>
        )}
        {order && (
          <div className="space-y-5 p-4 sm:p-6">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              <OrderStatusBadge status={order.status} />
              <span
                className={
                  order.refundDue ? "font-semibold text-red-700" : "text-muted"
                }
              >
                {order.paymentMethod === "cod" ? "Cash on delivery" : "Online"}{" "}
                ·{" "}
                {order.refundDue
                  ? "Paid — refund due"
                  : paymentLabels[order.paymentStatus]}
              </span>
              <span className="text-muted">Placed {when(order.placedAt)}</span>
            </div>

            {canFulfil && next.length > 0 && (
              <section className="panel space-y-4">
                <h3 className="text-sm font-medium">Next step</h3>
                <div className="flex flex-wrap gap-2">
                  {next.map((s) => (
                    <Btn
                      key={s}
                      disabled={busy}
                      look={destructive(s) ? "warn" : "solid"}
                      onClick={() =>
                        destructive(s)
                          ? setConfirm(s)
                          : patch({
                              status: s,
                              ...(s === "shipped" ? ship : {}),
                            })
                      }
                    >
                      {actionLabels[s] || statusLabels[s]}
                    </Btn>
                  ))}
                </div>
                {confirm && confirm !== "refunded" && (
                  <div
                    role="alertdialog"
                    className="rounded-lg bg-red-50 p-4 text-sm"
                  >
                    <p>
                      {confirm === "cancelled" ? "Cancel" : "Mark as returned"}{" "}
                      order {order.number}?
                      {confirm === "cancelled" &&
                        " Held stock goes back on sale."}
                      {order.paymentStatus === "paid" &&
                        " The order will be flagged for a refund."}
                    </p>
                    {confirm === "returned" && (
                      <label className="mt-3 flex items-start gap-2">
                        <input
                          type="checkbox"
                          className="mt-1 accent-olive"
                          checked={restock}
                          onChange={(e) => setRestock(e.target.checked)}
                        />
                        <span>
                          Pieces came back in sellable condition. Put them back
                          in stock.
                          <span className="block text-xs text-muted">
                            Untick if they are damaged; they are recorded as
                            damaged in stock history.
                          </span>
                        </span>
                      </label>
                    )}
                    <div className="mt-3 flex gap-2">
                      <Btn
                        look="danger"
                        disabled={busy}
                        onClick={() =>
                          patch({
                            status: confirm,
                            ...(confirm === "returned" ? { restock } : {}),
                          })
                        }
                      >
                        Yes, continue
                      </Btn>
                      <Btn
                        onClick={() => setConfirm(null)}
                        className="bg-white"
                      >
                        Back
                      </Btn>
                    </div>
                  </div>
                )}
              </section>
            )}

            {canFulfil && order.status !== "cancelled" && (
              <form
                className="panel grid gap-3 sm:grid-cols-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  patch(ship);
                }}
              >
                <h3 className="text-sm font-medium sm:col-span-3">Shipping</h3>
                {shipFields.map(([key, label, placeholder, type]) => (
                  <label key={key} className="label">
                    {label}
                    <input
                      className="field"
                      type={type}
                      placeholder={placeholder}
                      value={ship[key]}
                      onChange={(e) =>
                        setShip({ ...ship, [key]: e.target.value })
                      }
                    />
                  </label>
                ))}
                <div className="sm:col-span-3">
                  <Btn type="submit" disabled={busy}>
                    Save shipping details
                  </Btn>
                </div>
              </form>
            )}

            <OrderItems order={order} />

            <div className="grid gap-5 sm:grid-cols-2">
              <section className="panel text-sm leading-6">
                <h3 className="mb-2 font-medium">Customer</h3>
                <p>{order.address.name}</p>
                <p className="break-all text-muted">{order.email}</p>
                <p className="text-muted">{order.address.phone}</p>
                <address className="mt-2 not-italic">
                  {order.address.line}
                  <br />
                  {order.address.city}, {order.address.state} –{" "}
                  {order.address.pin}
                </address>
              </section>
              <section className="panel text-sm">
                <h3 className="mb-2 font-medium">Payment</h3>
                <PaymentAttempts order={order} />
                {actor.role === "admin" && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {unpaid && (
                      <Btn
                        disabled={busy}
                        onClick={() =>
                          recordPayment("paid", "Recorded by staff")
                        }
                      >
                        Mark paid
                      </Btn>
                    )}
                    {order.paymentStatus === "paid" &&
                      (confirm === "refunded" ? (
                        <Btn
                          look="danger"
                          disabled={busy}
                          onClick={() => recordPayment("refunded", "")}
                        >
                          Confirm refund issued
                        </Btn>
                      ) : (
                        <Btn onClick={() => setConfirm("refunded")}>
                          Record refund
                        </Btn>
                      ))}
                  </div>
                )}
              </section>
            </div>

            <section className="panel">
              <h3 className="mb-3 text-sm font-medium">Timeline & notes</h3>
              <form
                className="mb-4 flex gap-2"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (await run("/notes", "POST", { text: note })) setNote("");
                }}
              >
                <input
                  className="field mt-0"
                  aria-label="Internal note"
                  placeholder="Add an internal note (customers don't see these)"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={2000}
                />
                <Btn type="submit" look="solid" disabled={busy || !note.trim()}>
                  Add
                </Btn>
              </form>
              <ol className="space-y-3 border-l-2 border-stone-200 pl-4 text-sm">
                {[...(order.events || [])].reverse().map((e) => (
                  <li
                    key={e.id}
                    className={
                      e.kind === "note" ? "rounded-lg bg-amber-50 p-2" : ""
                    }
                  >
                    <p>{e.message}</p>
                    <p className="text-[11px] text-muted">
                      {e.kind === "note" ? "Note · " : ""}
                      {e.actor} · {when(e.createdAt)}
                    </p>
                  </li>
                ))}
              </ol>
            </section>
          </div>
        )}
      </aside>
    </div>
  );
}
