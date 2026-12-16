"use client";
import { Boxes, CheckCircle2, PackagePlus } from "lucide-react";
import { Pill, rupees, useLoad } from "./kit";
import {
  stockState,
  variantLabel,
  type StockRow,
  type StockSummary,
} from "./types";

// Overview card: sizes running out and what is owed to vendors.
export default function StockAlerts({
  onInventory,
  onPurchase,
}: {
  onInventory: () => void;
  onPurchase: () => void;
}) {
  const rows = useLoad<StockRow[]>("/admin/inventory");
  const summary = useLoad<StockSummary>("/admin/inventory/summary");
  if (!rows.data || !summary.data) return null;
  // Published products first: those are the ones shoppers can't buy.
  const alerts = rows.data
    .filter(
      (r) => r.product.published && ["low", "out"].includes(stockState(r)),
    )
    .sort((a, b) => a.available - b.available)
    .slice(0, 6);
  const s = summary.data;
  return (
    <section className="panel mb-8">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-medium">Stock to watch</h2>
          <p className="mt-1 text-xs text-muted">
            {s.units} units on shelf · {s.low} low · {s.out} out of stock
            {s.vendorDue ? ` · ${rupees(s.vendorDue)} owed to vendors` : ""}
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={onInventory} className="btn-outline rounded-lg">
            <Boxes size={15} /> Inventory
          </button>
          <button onClick={onPurchase} className="btn rounded-lg">
            <PackagePlus size={15} /> Record purchase
          </button>
        </div>
      </div>
      {alerts.length ? (
        <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {alerts.map((r) => (
            <li
              key={r.id}
              className="flex items-center justify-between gap-3 rounded-lg border p-3 text-xs"
            >
              <div className="min-w-0">
                <p className="truncate font-medium">{r.product.name}</p>
                <p className="text-[10px] text-muted">
                  {variantLabel(r.size, r.color)} ·{" "}
                  <span className="font-mono">{r.sku}</span>
                </p>
              </div>
              {r.available ? (
                <Pill tone="amber">{r.available} left</Pill>
              ) : (
                <Pill tone="red">Sold out</Pill>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="flex items-center gap-2 text-xs text-muted">
          <CheckCircle2 size={14} className="text-emerald-600" />
          Every published size is above its low-stock level.
        </p>
      )}
    </section>
  );
}
