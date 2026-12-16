"use client";
import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { request } from "../api";
import { Alert, PageHead } from "../stock/kit";
import ExportsView from "./ExportsView";
import type { Report } from "./types";
import { ProductsView, SalesView, StockView, VendorsView } from "./views";

const ist = (d: Date) =>
  d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const ago = (days: number) => ist(new Date(Date.now() - days * 86400000));
function preset(key: string): [string, string] {
  const today = ist(new Date());
  const [y, m] = today.split("-").map(Number);
  const pad = (n: number) => String(n).padStart(2, "0");
  switch (key) {
    case "today":
      return [today, today];
    case "7":
      return [ago(6), today];
    case "90":
      return [ago(89), today];
    case "month":
      return [`${y}-${pad(m)}-01`, today];
    case "last-month": {
      const py = m === 1 ? y - 1 : y,
        pm = m === 1 ? 12 : m - 1;
      const end = new Date(Date.UTC(py, pm, 0)).getUTCDate();
      return [`${py}-${pad(pm)}-01`, `${py}-${pad(pm)}-${pad(end)}`];
    }
    case "fy": {
      // Indian financial year starts on 1 April.
      const start = m >= 4 ? y : y - 1;
      return [`${start}-04-01`, today];
    }
    default:
      return [ago(29), today];
  }
}
const presets = [
  ["today", "Today"],
  ["7", "7 days"],
  ["30", "30 days"],
  ["90", "90 days"],
  ["month", "This month"],
  ["last-month", "Last month"],
  ["fy", "This financial year"],
] as const;
const tabs = ["Sales", "Products", "Stock", "Vendors", "Exports"] as const;
type Tab = (typeof tabs)[number];

export default function ReportsPanel() {
  const [chosen, setChosen] = useState("30");
  const [[from, to], setRange] = useState(preset("30"));
  const [tab, setTab] = useState<Tab>("Sales");
  const [data, setData] = useState<Report | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  async function load() {
    setLoading(true);
    setError("");
    try {
      setData(await request<Report>(`/admin/reports?from=${from}&to=${to}`));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    if (from <= to) void load();
  }, [from, to]);
  return (
    <div className="space-y-6">
      <PageHead
        eyebrow="Insights"
        title="Reports"
        text="Sales, margin, sizes, returns, stock health and vendor spend for any period, with a CSV for every table. Revenue counts orders that went ahead; cancelled, unpaid and returned orders are shown separately."
      >
        <button
          onClick={() => void load()}
          className="btn-outline rounded-lg"
          aria-label="Refresh report"
        >
          <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
        </button>
      </PageHead>

      <div className="flex flex-wrap items-end gap-3 rounded-xl border bg-white p-3">
        <div
          className="flex flex-wrap gap-1.5"
          role="group"
          aria-label="Period"
        >
          {presets.map(([key, label]) => (
            <button
              key={key}
              aria-pressed={chosen === key}
              onClick={() => {
                setChosen(key);
                setRange(preset(key));
              }}
              className={`rounded-full border px-3 py-1.5 text-xs ${chosen === key ? "border-ink bg-ink text-white" : "bg-white hover:bg-cream"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="ml-auto flex items-end gap-2 text-xs">
          {(["From", "To"] as const).map((l, i) => (
            <label key={l} className="label !text-[11px]">
              {l}
              <input
                type="date"
                max={ist(new Date())}
                value={i ? to : from}
                onChange={(e) => {
                  setChosen("");
                  setRange(i ? [from, e.target.value] : [e.target.value, to]);
                }}
                className="field !mt-1 !py-1.5 !text-xs"
              />
            </label>
          ))}
        </div>
      </div>
      {from > to && <Alert>The start date is after the end date.</Alert>}

      <div
        className="flex gap-2 overflow-x-auto border-b"
        role="tablist"
        aria-label="Report"
      >
        {tabs.map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`-mb-px shrink-0 border-b-2 px-4 py-2.5 text-sm ${tab === t ? "border-ink font-medium" : "border-transparent text-muted hover:text-ink"}`}
          >
            {t}
          </button>
        ))}
      </div>

      {error && <Alert onRetry={() => void load()}>{error}</Alert>}
      {tab === "Exports" ? (
        <ExportsView from={from} to={to} />
      ) : !data ? (
        <p className="panel text-sm text-muted">Preparing the report…</p>
      ) : (
        <div className={loading ? "opacity-60 transition-opacity" : ""}>
          {tab === "Sales" && <SalesView r={data} />}
          {tab === "Products" && <ProductsView r={data} />}
          {tab === "Stock" && <StockView r={data} />}
          {tab === "Vendors" && <VendorsView r={data} />}
        </div>
      )}
    </div>
  );
}
