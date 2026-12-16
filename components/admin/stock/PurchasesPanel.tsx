"use client";
import { useState } from "react";
import { Plus, RefreshCw, Search } from "lucide-react";
import { Alert, PageHead, day, rupees, useLoad } from "./kit";
import PurchaseDetail, { paymentPill, statusPill } from "./PurchaseDetail";
import PurchaseForm from "./PurchaseForm";
import type { Purchase } from "./types";

const tabs = [
  ["", "All"],
  ["open", "On the way"],
  ["draft", "Drafts"],
  ["received", "Received"],
  ["unpaid", "Payment due"],
  ["cancelled", "Cancelled"],
] as const;
type Tab = (typeof tabs)[number][0];
const inTab = (p: Purchase, tab: Tab) =>
  tab === ""
    ? true
    : tab === "open"
      ? p.status === "ordered" || p.status === "partially_received"
      : tab === "unpaid"
        ? p.paymentStatus === "unpaid" || p.paymentStatus === "partial"
        : p.status === tab;

export default function PurchasesPanel({
  startNew,
  onStarted,
}: {
  // Vendor to start a new purchase for ("" = no vendor), from another page.
  startNew: string | null;
  onStarted: () => void;
}) {
  const purchases = useLoad<Purchase[]>("/admin/purchases");
  const [tab, setTab] = useState<Tab>("");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<Purchase | null>(null);
  // Re-mounts the detail panel after an edit so it shows the saved items.
  const [version, setVersion] = useState(0);
  const [form, setForm] = useState<{
    purchase: Purchase | null;
    vendorId?: string;
  } | null>(startNew === null ? null : { purchase: null, vendorId: startNew });
  const q = query.trim().toLowerCase();
  const all = purchases.data || [];
  const list = all.filter(
    (p) =>
      inTab(p, tab) &&
      (!q ||
        [
          p.code,
          p.vendor.name,
          p.invoiceNumber,
          ...p.items.map((i) => `${i.sku} ${i.product.name}`),
        ]
          .join(" ")
          .toLowerCase()
          .includes(q)),
  );
  const replace = (p: Purchase) =>
    purchases.setData((rows) => {
      const list = rows || [];
      return list.some((r) => r.id === p.id)
        ? list.map((r) => (r.id === p.id ? p : r))
        : [p, ...list];
    });
  return (
    <div className="space-y-6">
      <PageHead
        eyebrow="Stock"
        title="Purchases"
        text="Stock you buy from vendors. Saving a purchase does not change stock; marking goods received does, even in parts. Record what you have paid to see what you still owe."
      >
        <button
          onClick={() => void purchases.load()}
          className="btn-outline rounded-lg"
          aria-label="Refresh purchases"
        >
          <RefreshCw size={15} />
        </button>
        <button
          onClick={() => setForm({ purchase: null })}
          className="btn rounded-lg"
        >
          <Plus size={15} /> New purchase
        </button>
      </PageHead>
      <div
        className="flex gap-2 overflow-x-auto pb-1"
        role="tablist"
        aria-label="Purchase status"
      >
        {tabs.map(([key, label]) => (
          <button
            key={key}
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-xs ${tab === key ? "border-ink bg-ink text-white" : "bg-white hover:bg-cream"}`}
          >
            {label}
            <span
              className={`rounded-full px-1.5 text-[10px] ${tab === key ? "bg-white/20" : "bg-stone-100"}`}
            >
              {all.filter((p) => inTab(p, key)).length}
            </span>
          </button>
        ))}
      </div>
      {purchases.error && (
        <Alert onRetry={purchases.load}>{purchases.error}</Alert>
      )}
      <section className="overflow-hidden rounded-xl border bg-white">
        <label className="flex items-center gap-2 border-b p-4">
          <Search size={16} className="text-muted" />
          <input
            aria-label="Search purchases"
            placeholder="Search purchase ID, vendor, invoice, SKU or product…"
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
                  "Purchase",
                  "Vendor",
                  "Units",
                  "Total",
                  "Status",
                  "Payment",
                ].map((h) => (
                  <th key={h} className="px-4 py-3 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {list.map((p) => (
                <tr
                  key={p.id}
                  tabIndex={0}
                  onClick={() => setOpen(p)}
                  onKeyDown={(e) => e.key === "Enter" && setOpen(p)}
                  className="cursor-pointer hover:bg-stone-50/70 focus:bg-cream"
                >
                  <td className="px-4 py-3">
                    <p className="font-medium">{p.code}</p>
                    <p className="text-[10px] text-muted">
                      {day(p.purchaseDate)}
                      {p.invoiceNumber && ` · Inv ${p.invoiceNumber}`}
                    </p>
                  </td>
                  <td className="px-4 py-3">{p.vendor.name}</td>
                  <td className="px-4 py-3 tabular-nums">
                    {p.receivedQty}/{p.quantity}
                    <span className="text-muted"> received</span>
                  </td>
                  <td className="px-4 py-3 tabular-nums">{rupees(p.total)}</td>
                  <td className="px-4 py-3">{statusPill(p)}</td>
                  <td className="px-4 py-3">{paymentPill(p)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {purchases.data && !list.length && (
            <p className="p-10 text-center text-sm text-muted">
              {all.length
                ? "No purchases in this view."
                : "No purchases yet. Record the stock you buy from vendors here."}
            </p>
          )}
          {!purchases.data && !purchases.error && (
            <p className="p-10 text-center text-sm text-muted">
              Loading purchases…
            </p>
          )}
        </div>
      </section>
      {open && !form && (
        <PurchaseDetail
          key={`${open.id}-${version}`}
          purchase={open}
          onClose={() => setOpen(null)}
          onChanged={replace}
          onEdit={() =>
            setForm({
              purchase: purchases.data?.find((r) => r.id === open.id) || open,
            })
          }
        />
      )}
      {form && (
        <PurchaseForm
          purchase={form.purchase}
          vendorId={form.vendorId}
          onClose={() => {
            setForm(null);
            onStarted();
          }}
          onSaved={(p) => {
            replace(p);
            setVersion((v) => v + 1);
            setForm(null);
            onStarted();
            setOpen(p);
          }}
        />
      )}
    </div>
  );
}
