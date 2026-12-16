"use client";
// The report tabs. Each table exports its own CSV.
import { Pill, Stat, rupees } from "../stock/kit";
import { variantLabel } from "../stock/types";
import { BarList, RevenueChart } from "./charts";
import DataTable from "./DataTable";
import type { Report } from "./types";

const pct = (n: number | null) => (n === null ? "—" : `${n}%`);
const methodLabel = (m: string) =>
  m === "cod" ? "Cash on delivery" : "Online";

export function SalesView({ r }: { r: Report }) {
  const s = r.sales;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Revenue"
          value={rupees(s.revenue)}
          hint={`${s.orders} orders · ${s.units} pieces`}
        />
        <Stat
          label="Average order"
          value={rupees(s.averageOrder)}
          hint={`${s.customers} customers, ${s.repeatCustomers} ordered again`}
        />
        <Stat
          label="Gross margin"
          value={s.marginPercent === null ? "—" : rupees(s.grossMargin)}
          hint={
            s.marginPercent === null
              ? "Record purchase costs to see margin"
              : `${s.marginPercent}% on ${s.costCoverage}% of sales with a known cost`
          }
        />
        <Stat
          label="Returns"
          value={`${s.returnRate}%`}
          hint={`${s.returnedOrders} orders · ${s.returnedUnits} pieces`}
          tone={
            s.returnRate >= 15 ? "bad" : s.returnRate >= 8 ? "warn" : undefined
          }
        />
      </div>
      <section className="panel">
        <RevenueChart daily={r.daily} />
      </section>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Discounts given" value={rupees(s.discount)} />
        <Stat label="Delivery & COD fees" value={rupees(s.shipping)} />
        <Stat label="Cancelled orders" value={s.cancelled} />
        <Stat
          label="Unpaid online orders"
          value={s.awaitingPayment}
          hint="Still waiting or expired"
        />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <BarList
          title="Revenue by category"
          rows={r.categories.map((c) => ({
            label: c.category.replaceAll("-", " "),
            value: c.revenue,
            hint: `${c.units} pieces`,
          }))}
          format={rupees}
        />
        <BarList
          title="Pieces sold by size"
          value="Plan your next purchase by size"
          rows={[...r.sizes]
            .sort((a, b) => b.units - a.units)
            .map((x) => ({ label: x.size, value: x.units }))}
        />
        <BarList
          title="Payment method"
          rows={r.payments.map((p) => ({
            label: methodLabel(p.method),
            value: p.revenue,
            hint: `${p.units} orders`,
          }))}
          format={rupees}
        />
        <BarList
          title="Top states"
          rows={r.regions
            .slice(0, 8)
            .map((x) => ({
              label: x.state,
              value: x.revenue,
              hint: `${x.units} orders`,
            }))}
          format={rupees}
        />
      </div>
    </div>
  );
}

export function ProductsView({ r }: { r: Report }) {
  return (
    <div className="space-y-6">
      <DataTable
        title="Products"
        note="Margin uses the average purchase cost of each size; blank when no cost is recorded."
        file="report-products"
        initialSort={4}
        rows={r.products}
        columns={[
          { label: "Product ID", value: (p) => p.code },
          {
            label: "Product",
            value: (p) => p.name,
            render: (p) => <span className="font-medium">{p.name}</span>,
          },
          { label: "Category", value: (p) => p.category },
          { label: "Pieces", value: (p) => p.units, numeric: true },
          {
            label: "Revenue",
            value: (p) => p.revenue,
            numeric: true,
            render: (p) => rupees(p.revenue),
          },
          {
            label: "Cost",
            value: (p) => (p.margin === null ? null : p.cost),
            numeric: true,
            render: (p) => (p.margin === null ? "—" : rupees(p.cost)),
          },
          {
            label: "Margin",
            value: (p) => p.margin,
            numeric: true,
            render: (p) => (p.margin === null ? "—" : rupees(p.margin)),
          },
          { label: "Returned", value: (p) => p.returns, numeric: true },
        ]}
      />
      <DataTable
        title="Sizes (SKUs)"
        file="report-skus"
        initialSort={4}
        rows={r.skus}
        columns={[
          {
            label: "SKU",
            value: (s) => s.sku,
            render: (s) => (
              <span className="font-mono text-[11px]">{s.sku}</span>
            ),
          },
          { label: "Product", value: (s) => s.name },
          {
            label: "Size · colour",
            value: (s) =>
              variantLabel(s.size === "One size" ? "" : s.size, s.color),
          },
          { label: "Pieces", value: (s) => s.units, numeric: true },
          {
            label: "Revenue",
            value: (s) => s.revenue,
            numeric: true,
            render: (s) => rupees(s.revenue),
          },
        ]}
      />
    </div>
  );
}

export function StockView({ r }: { r: Report }) {
  const dead = r.stock.filter((s) => s.onHand > 0 && !s.sold);
  const running = r.stock.filter(
    (s) => s.daysOfCover !== null && s.daysOfCover <= 14,
  );
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Stock value at cost"
          value={rupees(r.stock.reduce((t, s) => t + s.costValue, 0))}
        />
        <Stat
          label="Value at selling price"
          value={rupees(r.stock.reduce((t, s) => t + s.retailValue, 0))}
        />
        <Stat
          label="Running out (≤ 14 days)"
          value={running.length}
          tone={running.length ? "warn" : undefined}
          hint="At this period's sales speed"
        />
        <Stat
          label="Not selling"
          value={dead.length}
          tone={dead.length ? "warn" : undefined}
          hint="In stock, no sale this period"
        />
      </div>
      <DataTable
        title="Stock health by product"
        note={`Sales speed is from ${r.range.days} days. Sell-through = sold ÷ (sold + on shelf).`}
        file="report-stock"
        initialSort={6}
        rows={r.stock}
        columns={[
          { label: "Product ID", value: (s) => s.code },
          {
            label: "Product",
            value: (s) => s.name,
            render: (s) => (
              <span className="font-medium">
                {s.name} {!s.published && <Pill tone="grey">Draft</Pill>}
              </span>
            ),
          },
          { label: "On shelf", value: (s) => s.onHand, numeric: true },
          { label: "Can sell", value: (s) => s.available, numeric: true },
          { label: "Sold", value: (s) => s.sold, numeric: true },
          {
            label: "Sell-through",
            value: (s) => s.sellThrough,
            numeric: true,
            render: (s) => pct(s.sellThrough),
          },
          {
            label: "Value at cost",
            value: (s) => s.costValue,
            numeric: true,
            render: (s) =>
              s.uncosted === s.onHand && s.onHand ? "—" : rupees(s.costValue),
          },
          {
            label: "Days of stock",
            value: (s) => s.daysOfCover,
            numeric: true,
            render: (s) =>
              s.daysOfCover === null ? (
                s.onHand ? (
                  <Pill tone="amber">No sales</Pill>
                ) : (
                  "—"
                )
              ) : s.daysOfCover <= 14 ? (
                <Pill tone="red">{s.daysOfCover} days</Pill>
              ) : (
                `${s.daysOfCover} days`
              ),
          },
          {
            label: "Last sold",
            value: (s) => (s.lastSold ? s.lastSold.slice(0, 10) : null),
            render: (s) =>
              s.lastSold
                ? new Date(s.lastSold).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                    year: "2-digit",
                  })
                : "Never",
          },
        ]}
      />
    </div>
  );
}

export function VendorsView({ r }: { r: Report }) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat
          label="Bought this period"
          value={rupees(r.vendors.reduce((t, v) => t + v.billed, 0))}
        />
        <Stat
          label="Paid"
          value={rupees(r.vendors.reduce((t, v) => t + v.paid, 0))}
        />
        <Stat
          label="Still owed"
          value={rupees(r.vendors.reduce((t, v) => t + v.due, 0))}
          tone={r.vendors.some((v) => v.due) ? "warn" : undefined}
        />
      </div>
      <DataTable
        title="Purchases by vendor"
        note="Purchases dated in this period. Cancelled purchases count only what arrived."
        file="report-vendors"
        initialSort={3}
        rows={r.vendors}
        columns={[
          { label: "Vendor ID", value: (v) => v.code },
          {
            label: "Vendor",
            value: (v) => v.name,
            render: (v) => <span className="font-medium">{v.name}</span>,
          },
          { label: "Purchases", value: (v) => v.purchases, numeric: true },
          {
            label: "Billed",
            value: (v) => v.billed,
            numeric: true,
            render: (v) => rupees(v.billed),
          },
          {
            label: "Paid",
            value: (v) => v.paid,
            numeric: true,
            render: (v) => rupees(v.paid),
          },
          {
            label: "Owed",
            value: (v) => v.due,
            numeric: true,
            render: (v) =>
              v.due ? <Pill tone="amber">{rupees(v.due)}</Pill> : rupees(0),
          },
          { label: "Units ordered", value: (v) => v.units, numeric: true },
          { label: "Units received", value: (v) => v.received, numeric: true },
        ]}
      />
      <DataTable
        title="Purchases by month"
        file="report-purchase-months"
        initialSort={0}
        rows={r.purchaseMonths}
        columns={[
          { label: "Month", value: (m) => m.month },
          {
            label: "Billed",
            value: (m) => m.billed,
            numeric: true,
            render: (m) => rupees(m.billed),
          },
          {
            label: "Paid",
            value: (m) => m.paid,
            numeric: true,
            render: (m) => rupees(m.paid),
          },
        ]}
      />
    </div>
  );
}
