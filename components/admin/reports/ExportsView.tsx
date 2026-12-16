"use client";
import { useState } from "react";
import { Download } from "lucide-react";
import type { Product } from "@/lib/types";
import { request } from "../api";
import type { Purchase, StockRow, Vendor } from "../stock/types";
import { downloadCsv, stamp } from "./csv";

type Job = {
  key: string;
  title: string;
  text: string;
  ranged?: boolean;
  run: (
    q: string,
    from: string,
    to: string,
  ) => Promise<[string[], unknown[][]]>;
};

const jobs: Job[] = [
  {
    key: "sales-lines",
    title: "Sales, line by line",
    text: "Every order line with order number, date, status, payment, state, coupon, SKU, size, quantity and amount.",
    ranged: true,
    run: async (q) => {
      const rows = await request<Record<string, unknown>[]>(
        `/admin/reports/sales-lines?${q}`,
      );
      const keys = [
        "order",
        "date",
        "status",
        "payment",
        "paymentStatus",
        "state",
        "coupon",
        "sku",
        "product",
        "size",
        "color",
        "quantity",
        "unitPrice",
        "amount",
      ];
      return [
        [
          "Order",
          "Date",
          "Status",
          "Payment",
          "Payment status",
          "State",
          "Coupon",
          "SKU",
          "Product",
          "Size",
          "Colour",
          "Qty",
          "Unit price",
          "Amount",
        ],
        rows.map((r) => keys.map((k) => r[k])),
      ];
    },
  },
  {
    key: "moves",
    title: "Stock history",
    text: "Every stock movement: opening, purchases received, shipped sales, returns, damage and corrections, with reference and reason.",
    ranged: true,
    run: async (q) => {
      const rows = await request<Record<string, unknown>[]>(
        `/admin/reports/moves?${q}`,
      );
      const keys = [
        "date",
        "type",
        "sku",
        "product",
        "size",
        "color",
        "quantity",
        "onHandAfter",
        "reference",
        "reason",
        "by",
      ];
      return [
        [
          "Date & time",
          "Type",
          "SKU",
          "Product",
          "Size",
          "Colour",
          "Change",
          "On shelf after",
          "Reference",
          "Reason",
          "By",
        ],
        rows.map((r) =>
          keys.map((k) =>
            k === "date"
              ? new Date(String(r[k])).toLocaleString("en-IN")
              : r[k],
          ),
        ),
      ];
    },
  },
  {
    key: "stock",
    title: "Current stock by SKU",
    text: "Today's on-shelf, held and sellable units for every size, with average cost and selling price.",
    run: async () => {
      const rows = await request<StockRow[]>("/admin/inventory");
      return [
        [
          "SKU",
          "Product ID",
          "Product",
          "Size",
          "Colour",
          "Active",
          "On shelf",
          "Held",
          "Can sell",
          "Low-stock level",
          "Avg cost",
          "Selling price",
        ],
        rows.map((r) => [
          r.sku,
          r.product.code,
          r.product.name,
          r.size,
          r.color,
          r.active ? "Yes" : "No",
          r.onHand,
          r.reserved,
          r.available,
          r.minStock,
          r.averageCost ?? "",
          r.product.price,
        ]),
      ];
    },
  },
  {
    key: "catalogue",
    title: "Product catalogue",
    text: "Every product with its ID, category, prices, status and SKUs, one row per size.",
    run: async () => {
      const rows = await request<Product[]>("/admin/products");
      return [
        [
          "Product ID",
          "Product",
          "Slug",
          "Category",
          "Type",
          "Price",
          "MRP",
          "Status",
          "SKU",
          "Size",
          "Colour",
          "On shelf",
        ],
        rows.flatMap((p) =>
          (p.variants?.length ? p.variants : [null]).map((v) => [
            p.number ? `PRD-${String(p.number).padStart(4, "0")}` : "",
            p.name,
            p.slug,
            p.category,
            p.subCategory,
            p.price,
            p.originalPrice,
            p.published ? "Published" : "Draft",
            v?.sku || "",
            v?.size || "",
            v?.color || "",
            v?.onHand ?? "",
          ]),
        ),
      ];
    },
  },
  {
    key: "purchases",
    title: "Purchases, line by line",
    text: "Each item of each purchase dated in the period: vendor, invoice, SKU, ordered and received quantity, cost and payment status.",
    ranged: true,
    run: async (_q, from, to) => {
      const rows = (await request<Purchase[]>("/admin/purchases")).filter(
        (p) => p.purchaseDate >= from && p.purchaseDate <= to,
      );
      return [
        [
          "Purchase",
          "Date",
          "Vendor",
          "Invoice",
          "Status",
          "Payment",
          "SKU",
          "Product",
          "Size",
          "Colour",
          "Ordered",
          "Received",
          "Unit cost",
          "Line total",
          "Extra charges (purchase)",
          "Purchase total",
          "Paid (purchase)",
        ],
        rows.flatMap((p) =>
          p.items.map((i) => [
            p.code,
            p.purchaseDate,
            p.vendor.name,
            p.invoiceNumber,
            p.status,
            p.paymentStatus,
            i.sku,
            i.product.name,
            i.size,
            i.color,
            i.quantity,
            i.receivedQty,
            i.unitCost,
            i.quantity * i.unitCost,
            p.additionalCharges,
            p.total,
            p.amountPaid,
          ]),
        ),
      ];
    },
  },
  {
    key: "vendors",
    title: "Vendors",
    text: "All vendors with contact details, GST number, total bought and amount owed.",
    run: async () => {
      const rows = await request<Vendor[]>("/admin/vendors");
      return [
        [
          "Vendor ID",
          "Name",
          "Contact person",
          "Mobile",
          "WhatsApp",
          "GST",
          "Address",
          "Active",
          "Purchases",
          "Total bought",
          "Owed",
        ],
        rows.map((v) => [
          v.code,
          v.name,
          v.contactPerson,
          v.mobile,
          v.whatsapp,
          v.gstNumber,
          v.address,
          v.active ? "Yes" : "No",
          v.purchases,
          v.totalPurchased,
          v.due,
        ]),
      ];
    },
  },
];

export default function ExportsView({
  from,
  to,
}: {
  from: string;
  to: string;
}) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  async function run(job: Job) {
    setBusy(job.key);
    setError("");
    try {
      const [header, rows] = await job.run(`from=${from}&to=${to}`, from, to);
      downloadCsv(
        job.ranged ? `${job.key}-${from}-to-${to}` : `${job.key}-${stamp()}`,
        header,
        rows,
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        Files open in Excel or Google Sheets. Period-based files use the dates
        chosen above; the others are a snapshot of today. Order-level exports
        are on the Orders page.
      </p>
      {error && (
        <p
          role="alert"
          className="rounded-lg bg-red-50 p-3 text-sm text-red-700"
        >
          {error}
        </p>
      )}
      <ul className="grid gap-3 md:grid-cols-2">
        {jobs.map((j) => (
          <li
            key={j.key}
            className="flex flex-col justify-between gap-3 rounded-xl border bg-white p-4"
          >
            <div>
              <p className="text-sm font-medium">{j.title}</p>
              <p className="mt-1 text-xs leading-5 text-muted">{j.text}</p>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-muted">
                {j.ranged ? `${from} → ${to}` : "As of today"}
              </span>
              <button
                disabled={Boolean(busy)}
                onClick={() => void run(j)}
                className="btn-outline !min-h-9 rounded-lg !px-3 !py-1.5"
              >
                <Download size={13} />{" "}
                {busy === j.key ? "Preparing…" : "Download CSV"}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
