"use client";
import { useState } from "react";
import { Download, Upload } from "lucide-react";
import { downloadCsv, parseCsv, stamp } from "../reports/csv";
import { Alert, Drawer, Pill, send } from "./kit";
import { variantLabel, type StockRow } from "./types";

type Row = { sku: string; counted: number | null; minStock: number | null };
type Result = {
  applied: boolean;
  changes: number;
  errors: number;
  rows: {
    sku: string;
    product: string;
    size: string;
    color: string;
    onHand: number | null;
    counted: number | null;
    change: number;
    minStock: number | null;
    newMinStock: number | null;
    error: string;
  }[];
};
const norm = (h: string) => h.toLowerCase().replace(/[^a-z]/g, "");

// Turns a sheet into rows. Needs a SKU column plus a count and/or level.
function readSheet(text: string): Row[] {
  const [head, ...body] = parseCsv(text);
  if (!head) throw new Error("The file is empty.");
  const cols = head.map(norm);
  const find = (...names: string[]) => cols.findIndex((c) => names.includes(c));
  const sku = find("sku");
  const count = find("counted", "count", "physicalcount", "newcount");
  const min = find("lowstocklevel", "minstock", "minimumstock", "reorderlevel");
  if (sku < 0) throw new Error("Add a column named SKU.");
  if (count < 0 && min < 0)
    throw new Error("Add a column named Counted and/or Low-stock level.");
  const num = (v: string | undefined) => {
    const t = (v ?? "").trim();
    if (!t) return null;
    const n = Number(t);
    if (!Number.isInteger(n) || n < 0)
      throw new Error(`"${t}" is not a whole number.`);
    return n;
  };
  return body
    .filter((r) => r[sku]?.trim())
    .map((r) => ({
      sku: r[sku].trim(),
      counted: count < 0 ? null : num(r[count]),
      minStock: min < 0 ? null : num(r[min]),
    }))
    .filter((r) => r.counted !== null || r.minStock !== null);
}

export default function StockImport({
  stock,
  onClose,
  onDone,
}: {
  stock: StockRow[];
  onClose: () => void;
  onDone: () => void;
}) {
  const [rows, setRows] = useState<Row[]>([]);
  const [file, setFile] = useState("");
  const [reason, setReason] = useState("Physical stock count");
  const [preview, setPreview] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function check(next: Row[], apply: boolean) {
    setBusy(true);
    setError("");
    try {
      const r = await send<Result>("/admin/inventory/import", "POST", {
        rows: next,
        reason,
        apply,
      });
      setPreview(r);
      if (apply) onDone();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function choose(f: File) {
    setError("");
    setPreview(null);
    try {
      const parsed = readSheet(await f.text());
      if (!parsed.length)
        throw new Error("No rows with a count or level were found.");
      setRows(parsed);
      setFile(f.name);
      await check(parsed, false);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const template = () =>
    downloadCsv(
      `stock-count-sheet-${stamp()}`,
      [
        "SKU",
        "Product",
        "Size",
        "Colour",
        "On shelf now",
        "Counted",
        "Low-stock level",
      ],
      stock
        .filter((r) => r.active)
        .map((r) => [
          r.sku,
          r.product.name,
          r.size,
          r.color,
          r.onHand,
          "",
          r.minStock,
        ]),
    );
  const changed =
    preview?.rows.filter(
      (r) => !r.error && (r.change || r.newMinStock !== null),
    ) || [];
  const problems = preview?.rows.filter((r) => r.error) || [];
  return (
    <Drawer
      wide
      eyebrow="Inventory"
      title="Import stock count"
      onClose={onClose}
      footer={
        preview && !preview.applied ? (
          <button
            disabled={busy || !changed.length || reason.trim().length < 3}
            onClick={() => void check(rows, true)}
            className="btn rounded-lg"
          >
            {busy ? "Applying…" : `Apply ${changed.length} changes`}
          </button>
        ) : undefined
      }
    >
      <ol className="space-y-3 rounded-xl border bg-white p-4 text-sm">
        <li>
          <span className="font-medium">1.</span> Download the count sheet. It
          lists every SKU with today&apos;s count.
          <button
            onClick={template}
            className="btn-outline mt-2 flex !min-h-9 rounded-lg !py-1.5"
          >
            <Download size={14} /> Count sheet (CSV)
          </button>
        </li>
        <li>
          <span className="font-medium">2.</span> Fill <b>Counted</b> after
          counting the shelf, and change <b>Low-stock level</b> if you like.
          Leave a cell empty to skip it.
        </li>
        <li>
          <span className="font-medium">3.</span> Upload the file. Nothing
          changes until you check the preview and press Apply.
          <label className="btn-outline mt-2 flex w-fit cursor-pointer !min-h-9 rounded-lg !py-1.5">
            <Upload size={14} /> {file || "Choose CSV file"}
            <input
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void choose(f);
                e.target.value = "";
              }}
            />
          </label>
        </li>
      </ol>
      <label className="label">
        Reason (saved in each SKU&apos;s history)
        <input
          className="field"
          maxLength={300}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </label>
      {error && <Alert>{error}</Alert>}
      {preview?.applied && (
        <p
          role="status"
          className="rounded-lg bg-green-50 p-3 text-sm text-green-800"
        >
          Done. {preview.changes} SKUs updated
          {preview.errors ? `, ${preview.errors} rows skipped` : ""}.
        </p>
      )}
      {preview && (
        <section className="rounded-xl border bg-white">
          <h3 className="border-b p-3 text-sm font-medium">
            {preview.applied ? "Applied" : "Preview"}: {changed.length} changes
            {problems.length > 0 && `, ${problems.length} problems`}
            <span className="font-normal text-muted">
              {" "}
              · {preview.rows.length - changed.length - problems.length}{" "}
              unchanged
            </span>
          </h3>
          <div className="max-h-[50vh] overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-stone-50 text-[10px] uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-3 py-2 font-medium">SKU</th>
                  <th className="px-3 py-2 text-right font-medium">Now</th>
                  <th className="px-3 py-2 text-right font-medium">Counted</th>
                  <th className="px-3 py-2 text-right font-medium">Change</th>
                  <th className="px-3 py-2 font-medium">Low-stock level</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {[...problems, ...changed].map((r, i) => (
                  <tr
                    key={`${r.sku}-${i}`}
                    className={r.error ? "bg-red-50/60" : ""}
                  >
                    <td className="px-3 py-2">
                      <p className="font-mono text-[11px]">{r.sku}</p>
                      <p className="text-[10px] text-muted">
                        {r.error
                          ? r.error
                          : `${r.product} · ${variantLabel(r.size, r.color)}`}
                      </p>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {r.onHand ?? "—"}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {r.counted ?? "—"}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {r.error ? (
                        <Pill tone="red">Skipped</Pill>
                      ) : r.change ? (
                        <span
                          className={
                            r.change < 0 ? "text-red-700" : "text-emerald-700"
                          }
                        >
                          {r.change > 0 ? "+" : ""}
                          {r.change}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-3 py-2">
                      {r.newMinStock !== null
                        ? `${r.minStock} → ${r.newMinStock}`
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!changed.length && !problems.length && (
              <p className="p-6 text-center text-xs text-muted">
                The file matches current stock. Nothing to change.
              </p>
            )}
          </div>
        </section>
      )}
    </Drawer>
  );
}
