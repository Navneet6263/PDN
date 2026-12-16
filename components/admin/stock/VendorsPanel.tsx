"use client";
import { useState } from "react";
import VendorForm from "./VendorForm";
import { Plus, Search } from "lucide-react";
import { Alert, Drawer, PageHead, Pill, day, rupees, useLoad } from "./kit";
import { purchaseLabels, type Purchase, type Vendor } from "./types";

export default function VendorsPanel({
  canDelete,
  onPurchase,
}: {
  canDelete: boolean;
  onPurchase: (vendorId: string) => void;
}) {
  const vendors = useLoad<Vendor[]>("/admin/vendors");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Vendor | "new" | null>(null);
  const [profile, setProfile] = useState<Vendor | null>(null);
  const q = query.trim().toLowerCase();
  const list = (vendors.data || []).filter(
    (v) =>
      !q ||
      [v.name, v.code, v.contactPerson, v.mobile, v.gstNumber]
        .join(" ")
        .toLowerCase()
        .includes(q),
  );
  return (
    <div className="space-y-6">
      <PageHead
        eyebrow="Stock"
        title="Vendors"
        text="The suppliers you buy from. A vendor with purchases on record can be marked inactive but never deleted, so your purchase history stays complete."
      >
        <button onClick={() => setEditing("new")} className="btn rounded-lg">
          <Plus size={15} /> Add vendor
        </button>
      </PageHead>
      {vendors.error && <Alert onRetry={vendors.load}>{vendors.error}</Alert>}
      <section className="overflow-hidden rounded-xl border bg-white">
        <label className="flex items-center gap-2 border-b p-4">
          <Search size={16} className="text-muted" />
          <input
            aria-label="Search vendors"
            placeholder="Search name, vendor ID, contact, mobile or GST…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full py-1 text-sm outline-none"
          />
        </label>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead className="bg-stone-50 text-[10px] uppercase tracking-wider text-muted">
              <tr>
                {[
                  "Vendor",
                  "Contact",
                  "Purchases",
                  "Total bought",
                  "Owed",
                  "Last purchase",
                ].map((h) => (
                  <th key={h} className="px-4 py-3 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {list.map((v) => (
                <tr
                  key={v.id}
                  tabIndex={0}
                  onClick={() => setProfile(v)}
                  onKeyDown={(e) => e.key === "Enter" && setProfile(v)}
                  className={`cursor-pointer hover:bg-stone-50/70 focus:bg-cream ${v.active ? "" : "opacity-60"}`}
                >
                  <td className="px-4 py-3">
                    <p className="font-medium">{v.name}</p>
                    <p className="text-[10px] text-muted">
                      {v.code}
                      {!v.active && " · Inactive"}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <p>{v.contactPerson || "—"}</p>
                    <p className="text-[10px] text-muted">{v.mobile}</p>
                  </td>
                  <td className="px-4 py-3 tabular-nums">{v.purchases}</td>
                  <td className="px-4 py-3 tabular-nums">
                    {rupees(v.totalPurchased || 0)}
                  </td>
                  <td className="px-4 py-3">
                    {v.due ? (
                      <Pill tone="amber">{rupees(v.due)}</Pill>
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {v.lastPurchase ? day(v.lastPurchase) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {vendors.data && !list.length && (
            <p className="p-10 text-center text-sm text-muted">
              {vendors.data.length
                ? "No vendors match."
                : "No vendors yet. Add the suppliers you buy stock from."}
            </p>
          )}
        </div>
      </section>
      {editing && (
        <VendorForm
          vendor={editing === "new" ? null : editing}
          canDelete={canDelete}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            setProfile(null);
            void vendors.load();
          }}
        />
      )}
      {profile && !editing && (
        <VendorProfile
          vendor={profile}
          onClose={() => setProfile(null)}
          onEdit={() => setEditing(profile)}
          onPurchase={() => onPurchase(profile.id)}
        />
      )}
    </div>
  );
}

function VendorProfile({
  vendor: v,
  onClose,
  onEdit,
  onPurchase,
}: {
  vendor: Vendor;
  onClose: () => void;
  onEdit: () => void;
  onPurchase: () => void;
}) {
  const purchases = useLoad<Purchase[]>(`/admin/purchases?vendorId=${v.id}`);
  return (
    <Drawer
      eyebrow={v.code}
      title={v.name}
      onClose={onClose}
      footer={
        <>
          <button onClick={onEdit} className="btn-outline rounded-lg">
            Edit vendor
          </button>
          {v.active && (
            <button onClick={onPurchase} className="btn rounded-lg">
              New purchase
            </button>
          )}
        </>
      }
    >
      <dl className="grid gap-3 rounded-xl border bg-white p-4 text-xs sm:grid-cols-2">
        {[
          ["Contact person", v.contactPerson],
          ["Mobile", v.mobile],
          ["WhatsApp", v.whatsapp],
          ["GST number", v.gstNumber],
          ["Address", v.address],
          ["Remarks", v.remarks],
        ].map(([k, val]) => (
          <div
            key={k}
            className={
              k === "Address" || k === "Remarks" ? "sm:col-span-2" : ""
            }
          >
            <dt className="text-muted">{k}</dt>
            <dd className="mt-0.5 whitespace-pre-line">{val || "—"}</dd>
          </div>
        ))}
      </dl>
      <div className="grid grid-cols-3 gap-3 text-center">
        {[
          ["Purchases", String(v.purchases || 0)],
          ["Total bought", rupees(v.totalPurchased || 0)],
          ["Owed", rupees(v.due || 0)],
        ].map(([k, val]) => (
          <div key={k} className="rounded-xl border bg-white p-3">
            <p className="text-lg font-semibold tabular-nums">{val}</p>
            <p className="text-[11px] text-muted">{k}</p>
          </div>
        ))}
      </div>
      <section>
        <h3 className="mb-3 text-sm font-medium">Purchase history</h3>
        {purchases.error && (
          <Alert onRetry={purchases.load}>{purchases.error}</Alert>
        )}
        <ol className="divide-y rounded-xl border bg-white text-xs">
          {purchases.data?.map((p) => (
            <li
              key={p.id}
              className="flex items-center justify-between gap-3 p-3"
            >
              <div>
                <p className="font-medium">
                  {p.code}
                  {p.invoiceNumber && (
                    <span className="text-muted">
                      {" "}
                      · Invoice {p.invoiceNumber}
                    </span>
                  )}
                </p>
                <p className="text-[10px] text-muted">
                  {day(p.purchaseDate)} · {p.receivedQty}/{p.quantity} units
                  received
                </p>
              </div>
              <div className="text-right">
                <p className="font-semibold tabular-nums">{rupees(p.total)}</p>
                <p className="text-[10px] text-muted">
                  {purchaseLabels[p.status]}
                </p>
              </div>
            </li>
          ))}
          {purchases.data && !purchases.data.length && (
            <li className="p-4 text-center text-muted">No purchases yet.</li>
          )}
        </ol>
      </section>
    </Drawer>
  );
}
