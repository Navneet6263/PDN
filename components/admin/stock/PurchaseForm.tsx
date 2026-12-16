"use client";
import { useState, type FormEvent } from "react";
import { Search, Trash2 } from "lucide-react";
import { Alert, Drawer, rupees, send, useLoad } from "./kit";
import {
  variantLabel,
  type Purchase,
  type StockRow,
  type Vendor,
} from "./types";

type Line = {
  variantId: string;
  sku: string;
  name: string;
  label: string;
  quantity: string;
  unitCost: string;
};
const today = () => new Date().toISOString().slice(0, 10);

// Create a purchase, or edit one before any goods have arrived.
export default function PurchaseForm({
  purchase,
  vendorId,
  onClose,
  onSaved,
}: {
  purchase: Purchase | null;
  vendorId?: string;
  onClose: () => void;
  onSaved: (p: Purchase) => void;
}) {
  const vendors = useLoad<Vendor[]>("/admin/vendors");
  const stock = useLoad<StockRow[]>("/admin/inventory");
  const [vendor, setVendor] = useState(purchase?.vendor.id || vendorId || "");
  const [date, setDate] = useState(purchase?.purchaseDate || today());
  const [invoice, setInvoice] = useState(purchase?.invoiceNumber || "");
  const [status, setStatus] = useState<"draft" | "ordered">(
    purchase?.status === "draft" ? "draft" : "ordered",
  );
  const [charges, setCharges] = useState(
    String(purchase?.additionalCharges || 0),
  );
  const [notes, setNotes] = useState(purchase?.notes || "");
  const [lines, setLines] = useState<Line[]>(
    purchase?.items.map((i) => ({
      variantId: i.variantId,
      sku: i.sku,
      name: i.product.name,
      label: variantLabel(i.size, i.color),
      quantity: String(i.quantity),
      unitCost: String(i.unitCost),
    })) || [],
  );
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const q = query.trim().toLowerCase();
  const matches = q
    ? (stock.data || [])
        .filter(
          (r) =>
            r.active &&
            !lines.some((l) => l.variantId === r.id) &&
            [r.sku, r.product.name, r.product.code, r.size, r.color]
              .join(" ")
              .toLowerCase()
              .includes(q),
        )
        .slice(0, 8)
    : [];
  const add = (r: StockRow) => {
    setLines((ls) => [
      ...ls,
      {
        variantId: r.id,
        sku: r.sku,
        name: r.product.name,
        label: variantLabel(r.size, r.color),
        quantity: "1",
        unitCost: r.averageCost ? String(r.averageCost) : "",
      },
    ]);
    setQuery("");
  };
  // Add every size of a product in one go.
  const addAllSizes = (productId: string) => {
    const rows = (stock.data || []).filter(
      (r) =>
        r.active &&
        r.product.id === productId &&
        !lines.some((l) => l.variantId === r.id),
    );
    rows.forEach(add);
  };
  const update = (i: number, key: "quantity" | "unitCost", value: string) =>
    setLines((ls) => ls.map((l, j) => (j === i ? { ...l, [key]: value } : l)));
  const itemTotal = lines.reduce(
    (s, l) => s + (Number(l.quantity) || 0) * (Number(l.unitCost) || 0),
    0,
  );
  const total = itemTotal + (Number(charges) || 0);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!lines.length) return setError("Add at least one item.");
    setBusy(true);
    setError("");
    try {
      const body = {
        vendorId: vendor,
        purchaseDate: date,
        invoiceNumber: invoice,
        status,
        additionalCharges: Number(charges) || 0,
        notes,
        items: lines.map((l) => ({
          variantId: l.variantId,
          quantity: Number(l.quantity),
          unitCost: Number(l.unitCost),
        })),
      };
      onSaved(
        await send<Purchase>(
          purchase ? `/admin/purchases/${purchase.id}` : "/admin/purchases",
          purchase ? "PUT" : "POST",
          body,
        ),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const activeVendors = (vendors.data || []).filter(
    (v) => v.active || v.id === vendor,
  );
  return (
    <Drawer
      wide
      eyebrow={purchase ? purchase.code : "New purchase"}
      title={purchase ? "Edit purchase" : "Record a purchase"}
      onClose={onClose}
      footer={
        <>
          <p className="mr-auto self-center text-sm">
            Total <span className="font-semibold">{rupees(total)}</span>
          </p>
          <button
            type="submit"
            form="purchase-form"
            disabled={busy}
            className="btn rounded-lg"
          >
            {busy ? "Saving…" : "Save purchase"}
          </button>
        </>
      }
    >
      <form id="purchase-form" onSubmit={save} className="space-y-5">
        <section className="grid gap-4 rounded-xl border bg-white p-4 sm:grid-cols-2">
          <label className="label sm:col-span-2">
            Vendor
            <select
              required
              className="field"
              value={vendor}
              onChange={(e) => setVendor(e.target.value)}
            >
              <option value="">Choose a vendor…</option>
              {activeVendors.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} ({v.code})
                </option>
              ))}
            </select>
            {vendors.data && !vendors.data.length && (
              <span className="mt-1 block text-[11px] text-amber-700">
                Add a vendor on the Vendors page first.
              </span>
            )}
          </label>
          <label className="label">
            Purchase date
            <input
              required
              type="date"
              max={today()}
              className="field"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          <label className="label">
            Vendor invoice number
            <input
              maxLength={60}
              className="field"
              value={invoice}
              onChange={(e) => setInvoice(e.target.value)}
            />
          </label>
          {(!purchase || purchase.status === "draft") && (
            <fieldset className="sm:col-span-2">
              <legend className="label mb-2">Status</legend>
              <div className="flex flex-wrap gap-4 text-sm">
                {(
                  [
                    ["ordered", "Ordered — waiting for goods"],
                    ["draft", "Draft — not sent to the vendor yet"],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2">
                    <input
                      type="radio"
                      className="accent-olive"
                      checked={status === key}
                      onChange={() => setStatus(key)}
                    />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
        </section>

        <section className="rounded-xl border bg-white p-4">
          <h3 className="mb-3 text-sm font-medium">Items</h3>
          <div className="relative">
            <label className="flex items-center gap-2 rounded-md border px-3">
              <Search size={15} className="text-muted" />
              <input
                aria-label="Find a SKU to add"
                placeholder="Type a product name, product ID or SKU to add…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-full py-2.5 text-sm outline-none"
              />
            </label>
            {matches.length > 0 && (
              <ul className="absolute inset-x-0 top-full z-10 mt-1 max-h-72 overflow-y-auto rounded-lg border bg-white shadow-lg">
                {matches.map((r) => (
                  <li
                    key={r.id}
                    className="flex items-center justify-between gap-2 border-b px-3 py-2 text-xs last:border-0"
                  >
                    <button
                      type="button"
                      onClick={() => add(r)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate font-medium">
                        {r.product.name} · {variantLabel(r.size, r.color)}
                      </p>
                      <p className="font-mono text-[10px] text-muted">
                        {r.sku} · {r.onHand} on shelf
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => addAllSizes(r.product.id)}
                      className="shrink-0 text-[11px] text-olive underline"
                    >
                      All sizes
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead className="text-[10px] uppercase tracking-wider text-muted">
                <tr>
                  <th className="py-2 font-medium">SKU</th>
                  <th className="w-24 py-2 font-medium">Qty</th>
                  <th className="w-32 py-2 font-medium">Cost / unit (₹)</th>
                  <th className="w-24 py-2 text-right font-medium">Amount</th>
                  <th className="w-8" />
                </tr>
              </thead>
              <tbody className="divide-y">
                {lines.map((l, i) => (
                  <tr key={l.variantId}>
                    <td className="py-2 pr-2">
                      <p className="max-w-[240px] truncate font-medium">
                        {l.name}
                      </p>
                      <p className="text-[10px] text-muted">
                        <span className="font-mono">{l.sku}</span> · {l.label}
                      </p>
                    </td>
                    <td className="py-2 pr-2">
                      <input
                        required
                        aria-label={`Quantity for ${l.sku}`}
                        type="number"
                        min={1}
                        max={100000}
                        className="w-20 rounded-md border px-2 py-1.5"
                        value={l.quantity}
                        onChange={(e) => update(i, "quantity", e.target.value)}
                      />
                    </td>
                    <td className="py-2 pr-2">
                      <input
                        required
                        aria-label={`Cost per unit for ${l.sku}`}
                        type="number"
                        min={0}
                        step="0.01"
                        className="w-28 rounded-md border px-2 py-1.5"
                        value={l.unitCost}
                        onChange={(e) => update(i, "unitCost", e.target.value)}
                      />
                    </td>
                    <td className="py-2 text-right tabular-nums">
                      {rupees(
                        (Number(l.quantity) || 0) * (Number(l.unitCost) || 0),
                      )}
                    </td>
                    <td className="py-2 text-right">
                      <button
                        type="button"
                        aria-label={`Remove ${l.sku}`}
                        onClick={() =>
                          setLines((ls) => ls.filter((_, j) => j !== i))
                        }
                        className="rounded p-1 text-muted hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!lines.length && (
              <p className="py-6 text-center text-xs text-muted">
                Search above to add the sizes you bought.
              </p>
            )}
          </div>
        </section>

        <section className="grid gap-4 rounded-xl border bg-white p-4 sm:grid-cols-2">
          <label className="label">
            Additional charges (₹)
            <input
              type="number"
              min={0}
              step="0.01"
              className="field"
              value={charges}
              onChange={(e) => setCharges(e.target.value)}
            />
            <span className="mt-1 block text-[11px] font-normal text-muted">
              Freight, packing or tax not in the unit cost.
            </span>
          </label>
          <dl className="space-y-1 self-end text-sm">
            <div className="flex justify-between">
              <dt className="text-muted">Items</dt>
              <dd className="tabular-nums">{rupees(itemTotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted">Charges</dt>
              <dd className="tabular-nums">{rupees(Number(charges) || 0)}</dd>
            </div>
            <div className="flex justify-between border-t pt-1 font-semibold">
              <dt>Total</dt>
              <dd className="tabular-nums">{rupees(total)}</dd>
            </div>
          </dl>
          <label className="label sm:col-span-2">
            Notes
            <textarea
              rows={2}
              maxLength={1000}
              className="field"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </label>
        </section>
        <p className="text-xs text-muted">
          Stock does not change when you save. It goes up when you mark the
          goods as received.
        </p>
      </form>
      {error && <Alert>{error}</Alert>}
      {stock.error && <Alert onRetry={stock.load}>{stock.error}</Alert>}
    </Drawer>
  );
}
