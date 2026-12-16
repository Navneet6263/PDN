"use client";
import { useMemo, useState } from "react";
import Image from "next/image";
import { Download, FileUp, PackagePlus, RefreshCw, Search } from "lucide-react";
import { Alert, PageHead, Pill, Stat, rupees, stamp, useLoad } from "./kit";
import SkuDrawer from "./SkuDrawer";
import StockImport from "./StockImport";
import {
  moveLabels,
  stockState,
  variantLabel,
  type StockRow,
  type StockSummary,
} from "./types";

const filters = [
  ["all", "All SKUs"],
  ["low", "Low stock"],
  ["out", "Out of stock"],
  ["held", "Held for orders"],
  ["retired", "Retired sizes"],
] as const;
type Filter = (typeof filters)[number][0];
const csvCell = (v: unknown) => `"${String(v ?? "").replaceAll('"', '""')}"`;

export default function InventoryPanel({
  canEdit,
  onPurchase,
}: {
  canEdit: boolean;
  onPurchase: () => void;
}) {
  const rows = useLoad<StockRow[]>("/admin/inventory");
  const summary = useLoad<StockSummary>("/admin/inventory/summary");
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const refresh = () => {
    void rows.load();
    void summary.load();
  };
  const counts = useMemo(() => {
    const c: Record<Filter, number> = {
      all: 0,
      low: 0,
      out: 0,
      held: 0,
      retired: 0,
    };
    for (const r of rows.data || []) {
      const s = stockState(r);
      if (s === "retired") c.retired++;
      else {
        c.all++;
        if (s === "low") c.low++;
        if (s === "out") c.out++;
        if (r.reserved) c.held++;
      }
    }
    return c;
  }, [rows.data]);
  const list = (rows.data || []).filter((r) => {
    const s = stockState(r);
    const q = query.trim().toLowerCase();
    return (
      (filter === "retired" ? s === "retired" : s !== "retired") &&
      (filter === "all" ||
        filter === "retired" ||
        (filter === "held" ? r.reserved > 0 : s === filter)) &&
      (!q ||
        [r.sku, r.product.name, r.product.code, r.size, r.color]
          .join(" ")
          .toLowerCase()
          .includes(q))
    );
  });
  const selected = rows.data?.find((r) => r.id === open);
  function exportCsv() {
    const lines = [
      [
        "SKU",
        "Product ID",
        "Product",
        "Size",
        "Colour",
        "On shelf",
        "Held",
        "Can sell",
        "Low-stock level",
        "Avg cost",
        "Selling price",
      ],
      ...list.map((r) => [
        r.sku,
        r.product.code,
        r.product.name,
        r.size,
        r.color,
        r.onHand,
        r.reserved,
        r.available,
        r.minStock,
        r.averageCost ?? "",
        r.product.price,
      ]),
    ];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([lines.map((l) => l.map(csvCell).join(",")).join("\n")], {
        type: "text/csv",
      }),
    );
    a.download = `stock-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }
  const s = summary.data;
  return (
    <div className="space-y-6">
      <PageHead
        eyebrow="Stock"
        title="Inventory & SKUs"
        text="Every size and colour is its own SKU. Stock goes up when a purchase is received, is held when a customer orders and leaves the shelf when the order ships. Every change is kept in history."
      >
        <button
          onClick={refresh}
          className="btn-outline rounded-lg"
          aria-label="Refresh stock"
        >
          <RefreshCw size={15} />
        </button>
        <button
          onClick={exportCsv}
          disabled={!list.length}
          className="btn-outline rounded-lg"
        >
          <Download size={15} /> Export CSV
        </button>
        {canEdit && (
          <button
            onClick={() => setImporting(true)}
            disabled={!rows.data}
            className="btn-outline rounded-lg"
          >
            <FileUp size={15} /> Import count
          </button>
        )}
        {canEdit && (
          <button onClick={onPurchase} className="btn rounded-lg">
            <PackagePlus size={15} /> Record purchase
          </button>
        )}
      </PageHead>

      {summary.error && <Alert onRetry={summary.load}>{summary.error}</Alert>}
      {s && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 xl:grid-cols-6">
          <Stat
            label="Products"
            value={s.products}
            hint={`${s.skus} active SKUs`}
          />
          <Stat
            label="Units on shelf"
            value={s.units}
            hint={`${s.reserved} held for orders`}
          />
          <Stat
            label="Stock value at cost"
            value={rupees(s.costValue)}
            hint={
              s.uncosted
                ? `${s.uncosted} SKUs have no purchase cost yet`
                : "From purchase costs"
            }
          />
          <Stat label="Value at selling price" value={rupees(s.retailValue)} />
          <Stat
            label="Low / out of stock"
            value={`${s.low} / ${s.out}`}
            tone={s.out ? "bad" : s.low ? "warn" : undefined}
            hint="Tap to see them"
            onClick={() => setFilter(s.out ? "out" : "low")}
          />
          <Stat
            label="Owed to vendors"
            value={rupees(s.vendorDue)}
            hint={`${s.openPurchases} purchases on the way`}
            tone={s.vendorDue ? "warn" : undefined}
          />
        </div>
      )}

      <div
        className="flex gap-2 overflow-x-auto pb-1"
        role="tablist"
        aria-label="Stock filter"
      >
        {filters.map(([key, label]) => (
          <button
            key={key}
            role="tab"
            aria-selected={filter === key}
            onClick={() => setFilter(key)}
            className={`flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-xs ${filter === key ? "border-ink bg-ink text-white" : "bg-white hover:bg-cream"}`}
          >
            {label}
            <span
              className={`rounded-full px-1.5 text-[10px] ${filter === key ? "bg-white/20" : "bg-stone-100"}`}
            >
              {counts[key]}
            </span>
          </button>
        ))}
      </div>

      {rows.error && <Alert onRetry={rows.load}>{rows.error}</Alert>}
      <section className="overflow-hidden rounded-xl border bg-white">
        <label className="flex items-center gap-2 border-b p-4">
          <Search size={16} className="text-muted" />
          <input
            aria-label="Search stock"
            placeholder="Search SKU, product, product ID, size or colour…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full py-1 text-sm outline-none"
          />
        </label>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="bg-stone-50 text-[10px] uppercase tracking-wider text-muted">
              <tr>
                {[
                  "Product",
                  "SKU",
                  "Size · colour",
                  "On shelf",
                  "Held",
                  "Can sell",
                  "Status",
                ].map((h) => (
                  <th key={h} className="px-4 py-3 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {list.map((r) => {
                const state = stockState(r);
                return (
                  <tr
                    key={r.id}
                    tabIndex={0}
                    onClick={() => setOpen(r.id)}
                    onKeyDown={(e) => e.key === "Enter" && setOpen(r.id)}
                    className="cursor-pointer hover:bg-stone-50/70 focus:bg-cream"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="relative h-11 w-9 shrink-0 overflow-hidden rounded bg-stone-100">
                          {r.product.image && (
                            <Image
                              src={r.product.image}
                              alt=""
                              fill
                              sizes="36px"
                              className="object-cover"
                            />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="max-w-[220px] truncate font-medium">
                            {r.product.name}
                          </p>
                          <p className="text-[10px] text-muted">
                            {r.product.code}
                            {!r.product.published && " · Draft"}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px]">{r.sku}</td>
                    <td className="px-4 py-3">
                      {variantLabel(r.size, r.color)}
                    </td>
                    <td className="px-4 py-3 tabular-nums">{r.onHand}</td>
                    <td className="px-4 py-3 tabular-nums">
                      {r.reserved || "—"}
                    </td>
                    <td className="px-4 py-3 font-semibold tabular-nums">
                      {r.available}
                    </td>
                    <td className="px-4 py-3">
                      {state === "out" ? (
                        <Pill tone="red">Out of stock</Pill>
                      ) : state === "low" ? (
                        <Pill tone="amber">Low · min {r.minStock}</Pill>
                      ) : state === "retired" ? (
                        <Pill tone="grey">Size removed</Pill>
                      ) : (
                        <Pill tone="green">In stock</Pill>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {rows.data && !list.length && (
            <p className="p-10 text-center text-sm text-muted">
              {rows.data.length
                ? "No SKUs match this view."
                : "No SKUs yet. Add a product with sizes and colours to create them."}
            </p>
          )}
          {!rows.data && !rows.error && (
            <p className="p-10 text-center text-sm text-muted">
              Loading stock…
            </p>
          )}
        </div>
      </section>

      {s && s.recent.length > 0 && (
        <section className="panel">
          <h2 className="mb-4 font-medium">Recent stock activity</h2>
          <ol className="divide-y text-xs">
            {s.recent.map((m) => (
              <li
                key={m.id}
                className="flex items-center justify-between gap-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate">
                    <span className="font-medium">{moveLabels[m.type]}</span> ·{" "}
                    {m.product} ({variantLabel(m.size, m.color)})
                  </p>
                  <p className="text-[10px] text-muted">
                    {stamp(m.createdAt)} · {m.actor} ·{" "}
                    <span className="font-mono">{m.sku}</span>
                  </p>
                </div>
                <span
                  className={`shrink-0 font-semibold tabular-nums ${m.quantity < 0 ? "text-red-700" : "text-emerald-700"}`}
                >
                  {m.quantity > 0 ? "+" : ""}
                  {m.quantity}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {importing && rows.data && (
        <StockImport
          stock={rows.data}
          onClose={() => setImporting(false)}
          onDone={refresh}
        />
      )}
      {selected && (
        <SkuDrawer
          key={selected.id}
          row={selected}
          canEdit={canEdit}
          onClose={() => setOpen(null)}
          onChanged={refresh}
        />
      )}
    </div>
  );
}
