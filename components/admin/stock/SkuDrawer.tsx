"use client";
import { useState, type FormEvent } from "react";
import { Drawer, Alert, send, stamp, useLoad } from "./kit";
import {
  moveLabels,
  variantLabel,
  type Move,
  type MoveType,
  type StockRow,
} from "./types";

type Mode = "count" | "add" | "remove" | "damage";
const modes: [Mode, string, string][] = [
  ["count", "Physical count", "Shelf now holds"],
  ["add", "Add units", "Units to add"],
  ["remove", "Remove units", "Units to remove"],
  ["damage", "Damaged", "Damaged units"],
];
const order: MoveType[] = [
  "opening",
  "purchase",
  "return",
  "sale",
  "damage",
  "adjustment",
];

// One SKU: the stock formula, corrections, low-stock level and full history.
export default function SkuDrawer({
  row,
  canEdit,
  onClose,
  onChanged,
}: {
  row: StockRow;
  canEdit: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const moves = useLoad<Move[]>(`/admin/inventory/${row.id}/moves`);
  const [mode, setMode] = useState<Mode>("count");
  const [qty, setQty] = useState("");
  const [reason, setReason] = useState("");
  const [min, setMin] = useState(String(row.minStock));
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(work: () => Promise<unknown>, message: string) {
    setBusy(true);
    setError("");
    setDone("");
    try {
      await work();
      setDone(message);
      onChanged();
      void moves.load();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  function adjust(e: FormEvent) {
    e.preventDefault();
    const n = Number(qty);
    const body =
      mode === "count"
        ? { type: "count", counted: n, reason }
        : mode === "damage"
          ? { type: "damage", quantity: n, reason }
          : {
              type: "adjustment",
              quantity: mode === "add" ? n : -n,
              reason,
            };
    void run(
      () => send(`/admin/inventory/${row.id}/adjust`, "POST", body),
      "Stock updated.",
    ).then((ok) => {
      if (!ok) return;
      setQty("");
      setReason("");
    });
  }
  const sum = order.reduce((s, t) => s + (row.totals[t] || 0), 0);
  return (
    <Drawer
      eyebrow={`${row.product.code} · ${variantLabel(row.size, row.color)}`}
      title={row.sku}
      onClose={onClose}
    >
      <p className="text-sm font-medium">{row.product.name}</p>
      <div className="grid grid-cols-3 gap-3 text-center">
        {[
          ["On shelf", row.onHand],
          ["Held for orders", row.reserved],
          ["Can sell", row.available],
        ].map(([label, n]) => (
          <div key={label} className="rounded-xl border bg-white p-3">
            <p className="text-2xl font-semibold tabular-nums">{n}</p>
            <p className="text-[11px] text-muted">{label}</p>
          </div>
        ))}
      </div>

      <section className="rounded-xl border bg-white p-4">
        <h3 className="mb-3 text-sm font-medium">
          How the shelf count adds up
        </h3>
        <dl className="space-y-1.5 text-xs">
          {order.map((t) => (
            <div key={t} className="flex justify-between">
              <dt className="text-muted">{moveLabels[t]}</dt>
              <dd className="tabular-nums">
                {(row.totals[t] || 0) > 0 ? "+" : ""}
                {row.totals[t] || 0}
              </dd>
            </div>
          ))}
          <div className="flex justify-between border-t pt-2 font-semibold">
            <dt>On shelf</dt>
            <dd className="tabular-nums">{sum}</dd>
          </div>
        </dl>
        <p className="mt-3 text-[11px] leading-5 text-muted">
          Units held for orders leave the shelf when the order is marked
          shipped. Cancelled orders release them.
        </p>
      </section>

      {canEdit && (
        <form onSubmit={adjust} className="rounded-xl border bg-white p-4">
          <h3 className="mb-3 text-sm font-medium">Correct the stock</h3>
          <div className="mb-4 flex flex-wrap gap-2" role="radiogroup">
            {modes.map(([key, label]) => (
              <button
                type="button"
                key={key}
                role="radio"
                aria-checked={mode === key}
                onClick={() => setMode(key)}
                className={`rounded-full border px-3 py-1.5 text-xs ${mode === key ? "border-ink bg-ink text-white" : "bg-white hover:bg-cream"}`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-[140px_1fr]">
            <label className="label">
              {modes.find((m) => m[0] === mode)![2]}
              <input
                required
                type="number"
                min={mode === "count" ? 0 : 1}
                max={100000}
                className="field"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
              />
            </label>
            <label className="label">
              Reason (kept in history)
              <input
                required
                minLength={3}
                maxLength={300}
                className="field"
                placeholder={
                  mode === "damage"
                    ? "e.g. Stain on sleeve"
                    : mode === "count"
                      ? "e.g. Monthly stock count"
                      : "e.g. Found in the back room"
                }
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
          </div>
          <button disabled={busy} className="btn mt-4 rounded-lg">
            {busy ? "Saving…" : "Save correction"}
          </button>
        </form>
      )}

      {canEdit && (
        <form
          className="flex flex-wrap items-end gap-3 rounded-xl border bg-white p-4"
          onSubmit={(e) => {
            e.preventDefault();
            void run(
              () =>
                send(`/admin/variants/${row.id}`, "PATCH", {
                  minStock: Number(min),
                }),
              "Low-stock level saved.",
            );
          }}
        >
          <label className="label flex-1">
            Warn me when units to sell fall to
            <input
              type="number"
              min={0}
              max={100000}
              className="field"
              value={min}
              onChange={(e) => setMin(e.target.value)}
            />
          </label>
          <button disabled={busy} className="btn-outline rounded-lg">
            Save level
          </button>
        </form>
      )}

      {error && <Alert>{error}</Alert>}
      {done && (
        <p
          role="status"
          className="rounded-lg bg-green-50 p-3 text-sm text-green-800"
        >
          {done}
        </p>
      )}

      <section>
        <h3 className="mb-3 text-sm font-medium">History</h3>
        {moves.error && <Alert onRetry={moves.load}>{moves.error}</Alert>}
        <ol className="divide-y rounded-xl border bg-white">
          {moves.data?.map((m) => (
            <li
              key={m.id}
              className="flex items-start justify-between gap-3 p-3 text-xs"
            >
              <div className="min-w-0">
                <p className="font-medium">{moveLabels[m.type]}</p>
                <p className="mt-0.5 text-muted">{m.reason || "—"}</p>
                <p className="mt-0.5 text-[10px] text-muted">
                  {stamp(m.createdAt)} · {m.actor}
                </p>
              </div>
              <div className="shrink-0 text-right tabular-nums">
                <p
                  className={`font-semibold ${m.quantity < 0 ? "text-red-700" : "text-emerald-700"}`}
                >
                  {m.quantity > 0 ? "+" : ""}
                  {m.quantity}
                </p>
                <p className="text-[10px] text-muted">= {m.onHandAfter}</p>
              </div>
            </li>
          ))}
          {moves.data && !moves.data.length && (
            <li className="p-4 text-center text-xs text-muted">
              No stock movements yet.
            </li>
          )}
        </ol>
      </section>
    </Drawer>
  );
}
