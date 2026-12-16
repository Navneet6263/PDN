"use client";
import { useState } from "react";
import { FileImage, Search, X } from "lucide-react";
import { compressImage } from "@/lib/compress-image";
import { request } from "../api";
import { variantLabel, type StockRow } from "./types";

// Type-ahead to add SKUs to a purchase, one size or all sizes at once.
export function SkuPicker({
  rows,
  exclude,
  onAdd,
  onAddAll,
}: {
  rows: StockRow[];
  exclude: string[];
  onAdd: (r: StockRow) => void;
  onAddAll: (productId: string) => void;
}) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const matches = q
    ? rows
        .filter(
          (r) =>
            r.active &&
            !exclude.includes(r.id) &&
            [r.sku, r.product.name, r.product.code, r.size, r.color]
              .join(" ")
              .toLowerCase()
              .includes(q),
        )
        .slice(0, 8)
    : [];
  return (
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
                onClick={() => {
                  onAdd(r);
                  setQuery("");
                }}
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
                onClick={() => {
                  onAddAll(r.product.id);
                  setQuery("");
                }}
                className="shrink-0 text-[11px] text-olive underline"
              >
                All sizes
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Photo of the vendor's bill, compressed in the browser before upload.
export function InvoicePhoto({
  url,
  onChange,
}: {
  url: string;
  onChange: (url: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function upload(file: File) {
    setBusy(true);
    setError("");
    try {
      const blob = await compressImage(file, 2400);
      const { url } = await request<{ url: string }>("/admin/uploads", {
        method: "POST",
        headers: { "Content-Type": blob.type },
        body: blob,
      });
      onChange(url);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="label sm:col-span-2">
      Invoice photo
      <div className="mt-2 flex flex-wrap items-center gap-3">
        {url ? (
          <>
            <a
              href={url}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-2 rounded-md border bg-stone-50 px-3 py-2 text-xs font-normal underline"
            >
              <FileImage size={15} /> View invoice
            </a>
            <button
              type="button"
              onClick={() => onChange("")}
              className="flex items-center gap-1 text-xs font-normal text-muted hover:text-red-700"
            >
              <X size={13} /> Remove
            </button>
          </>
        ) : (
          <label className="btn-outline cursor-pointer rounded-lg">
            <FileImage size={15} />
            {busy ? "Uploading…" : "Upload photo"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              disabled={busy}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void upload(file);
                e.target.value = "";
              }}
            />
          </label>
        )}
        <span className="text-[11px] font-normal text-muted">
          JPEG, PNG or WebP. For a PDF bill, upload a screenshot or photo.
        </span>
      </div>
      {error && (
        <p role="alert" className="mt-1 text-xs font-normal text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
