"use client";
import { useState } from "react";
import { Alert, Drawer, Pill, day, rupees, send, stamp } from "./kit";
import { purchaseLabels, variantLabel, type Purchase } from "./types";

export const paymentPill = (p: Purchase) =>
  p.paymentStatus === "paid" ? (
    <Pill tone="green">Paid</Pill>
  ) : p.paymentStatus === "partial" ? (
    <Pill tone="amber">Part paid</Pill>
  ) : p.paymentStatus === "unpaid" ? (
    <Pill tone="red">Unpaid</Pill>
  ) : (
    <Pill tone="grey">Nothing owed</Pill>
  );
export const statusPill = (p: Purchase) => (
  <Pill
    tone={
      p.status === "received"
        ? "green"
        : p.status === "partially_received"
          ? "blue"
          : p.status === "cancelled"
            ? "grey"
            : "amber"
    }
  >
    {purchaseLabels[p.status]}
  </Pill>
);

// One purchase: receive goods (stock goes up here), record payment, cancel.
export default function PurchaseDetail({
  purchase: initial,
  onClose,
  onChanged,
  onEdit,
}: {
  purchase: Purchase;
  onClose: () => void;
  onChanged: (p: Purchase) => void;
  onEdit: () => void;
}) {
  const [p, setP] = useState(initial);
  const open = ["draft", "ordered", "partially_received"].includes(p.status);
  const remaining = (i: Purchase["items"][number]) =>
    i.quantity - i.receivedQty;
  const [arrived, setArrived] = useState<Record<string, string>>({});
  const [paid, setPaid] = useState(String(p.amountPaid));
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  async function run(path: string, body: object, message: string) {
    setBusy(true);
    setError("");
    setDone("");
    try {
      const next = await send<Purchase>(
        `/admin/purchases/${p.id}${path}`,
        "POST",
        body,
      );
      setP(next);
      setPaid(String(next.amountPaid));
      setArrived({});
      setConfirmCancel(false);
      setDone(message);
      onChanged(next);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const receive = (all: boolean) => {
    const items = p.items
      .map((i) => ({
        id: i.id,
        quantity: all ? remaining(i) : Number(arrived[i.id] || 0),
      }))
      .filter((i) => i.quantity > 0);
    void run(
      "/receive",
      { items },
      `${items.reduce((s, i) => s + i.quantity, 0)} units added to stock.`,
    );
  };
  const edited = Object.values(arrived).some((v) => Number(v) > 0);
  const canEdit = open && !p.receivedQty;
  return (
    <Drawer
      wide
      eyebrow={`${p.vendor.name} · ${day(p.purchaseDate)}`}
      title={p.code}
      onClose={onClose}
      footer={
        <>
          {open && !confirmCancel && (
            <button
              disabled={busy}
              onClick={() => setConfirmCancel(true)}
              className="btn-outline mr-auto rounded-lg text-red-700"
            >
              Cancel purchase
            </button>
          )}
          {confirmCancel && (
            <span className="mr-auto flex flex-wrap items-center gap-2 text-xs">
              {p.receivedQty
                ? "Received units stay in stock; the rest will not arrive."
                : "Nothing has arrived yet."}
              <button
                disabled={busy}
                onClick={() =>
                  void run(
                    "/status",
                    { status: "cancelled" },
                    "Purchase cancelled.",
                  )
                }
                className="btn rounded-lg bg-red-700"
              >
                Yes, cancel
              </button>
              <button
                onClick={() => setConfirmCancel(false)}
                className="underline"
              >
                Keep
              </button>
            </span>
          )}
          {canEdit && (
            <button onClick={onEdit} className="btn-outline rounded-lg">
              Edit items
            </button>
          )}
          {p.status === "draft" && (
            <button
              disabled={busy}
              onClick={() =>
                void run("/status", { status: "ordered" }, "Marked as ordered.")
              }
              className="btn rounded-lg"
            >
              Mark ordered
            </button>
          )}
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        {statusPill(p)}
        {paymentPill(p)}
        {p.invoiceNumber && (
          <span className="text-xs text-muted">Invoice {p.invoiceNumber}</span>
        )}
        {p.invoiceUrl && (
          <a
            href={p.invoiceUrl}
            target="_blank"
            rel="noreferrer"
            className="text-xs text-olive underline"
          >
            View invoice photo
          </a>
        )}
      </div>

      <section className="rounded-xl border bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-medium">
            Items · {p.receivedQty}/{p.quantity} received
          </h3>
          {open && (
            <div className="flex gap-2">
              <button
                disabled={busy || !edited}
                onClick={() => receive(false)}
                className="btn-outline rounded-lg"
              >
                Receive entered
              </button>
              <button
                disabled={busy}
                onClick={() => receive(true)}
                className="btn rounded-lg"
              >
                Receive all remaining
              </button>
            </div>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-xs">
            <thead className="text-[10px] uppercase tracking-wider text-muted">
              <tr>
                <th className="py-2 font-medium">SKU</th>
                <th className="py-2 font-medium">Ordered</th>
                <th className="py-2 font-medium">Received</th>
                <th className="py-2 font-medium">Cost</th>
                {open && <th className="w-28 py-2 font-medium">Arrived now</th>}
              </tr>
            </thead>
            <tbody className="divide-y">
              {p.items.map((i) => (
                <tr key={i.id}>
                  <td className="py-2 pr-2">
                    <p className="max-w-[240px] truncate font-medium">
                      {i.product.name}
                    </p>
                    <p className="text-[10px] text-muted">
                      <span className="font-mono">{i.sku}</span> ·{" "}
                      {variantLabel(i.size, i.color)}
                    </p>
                  </td>
                  <td className="py-2 tabular-nums">{i.quantity}</td>
                  <td className="py-2 tabular-nums">
                    {i.receivedQty}
                    {i.receivedQty >= i.quantity && (
                      <span className="ml-1 text-emerald-700">✓</span>
                    )}
                  </td>
                  <td className="py-2 tabular-nums">{rupees(i.unitCost)}</td>
                  {open && (
                    <td className="py-2">
                      {remaining(i) > 0 ? (
                        <input
                          type="number"
                          aria-label={`Units of ${i.sku} that arrived`}
                          min={0}
                          max={remaining(i)}
                          placeholder={`max ${remaining(i)}`}
                          className="w-24 rounded-md border px-2 py-1.5"
                          value={arrived[i.id] || ""}
                          onChange={(e) =>
                            setArrived((a) => ({
                              ...a,
                              [i.id]: e.target.value,
                            }))
                          }
                        />
                      ) : (
                        <span className="text-muted">Done</span>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid gap-4 rounded-xl border bg-white p-4 sm:grid-cols-2">
        <dl className="space-y-1 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted">Items + charges</dt>
            <dd className="tabular-nums">
              {rupees(p.total - p.additionalCharges)} +{" "}
              {rupees(p.additionalCharges)}
            </dd>
          </div>
          <div className="flex justify-between font-semibold">
            <dt>Owed to vendor</dt>
            <dd className="tabular-nums">{rupees(p.payable)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted">Paid</dt>
            <dd className="tabular-nums">{rupees(p.amountPaid)}</dd>
          </div>
          <div className="flex justify-between border-t pt-1">
            <dt className="text-muted">Balance</dt>
            <dd className="tabular-nums">
              {rupees(Math.max(0, p.payable - p.amountPaid))}
            </dd>
          </div>
        </dl>
        {p.payable > 0 && (
          <form
            className="flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void run(
                "/payment",
                { amountPaid: Number(paid) },
                "Payment saved.",
              );
            }}
          >
            <label className="label flex-1">
              Total paid so far (₹)
              <input
                type="number"
                min={0}
                max={p.payable}
                step="0.01"
                className="field"
                value={paid}
                onChange={(e) => setPaid(e.target.value)}
              />
            </label>
            <button disabled={busy} className="btn-outline rounded-lg">
              Save
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void run(
                  "/payment",
                  { amountPaid: p.payable },
                  "Marked fully paid.",
                )
              }
              className="btn rounded-lg"
            >
              Paid in full
            </button>
          </form>
        )}
      </section>

      {error && <Alert>{error}</Alert>}
      {done && (
        <p
          role="status"
          className="rounded-lg bg-green-50 p-3 text-sm text-green-800"
        >
          {done}
        </p>
      )}
      {p.notes && (
        <p className="whitespace-pre-line rounded-xl border bg-white p-4 text-xs">
          {p.notes}
        </p>
      )}
      <p className="text-[11px] text-muted">
        Created by {p.createdBy} on {stamp(p.createdAt)}
      </p>
    </Drawer>
  );
}
