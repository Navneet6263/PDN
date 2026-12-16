"use client";
// Single-series charts: one hue (validated on white), thin marks, recessive
// axes, hover/focus tooltips and a screen-reader table for every chart.
import { useState, type KeyboardEvent } from "react";
import { rupees } from "../stock/kit";

const MARK = "#257de0";

type Point = { day: string; revenue: number; orders: number; units: number };

// Long ranges read better as weeks or months than as hundreds of slivers.
function bucket(points: Point[]) {
  if (points.length <= 62) return { unit: "day", points };
  const byMonth = points.length > 180;
  const map = new Map<string, Point>();
  for (const p of points) {
    const d = new Date(`${p.day}T00:00:00`);
    const key = byMonth
      ? p.day.slice(0, 7)
      : new Date(
          d.getTime() - ((d.getDay() + 6) % 7) * 86400000,
        ).toLocaleDateString("en-CA");
    const b = map.get(key) || { day: key, revenue: 0, orders: 0, units: 0 };
    b.revenue += p.revenue;
    b.orders += p.orders;
    b.units += p.units;
    map.set(key, b);
  }
  return { unit: byMonth ? "month" : "week", points: [...map.values()] };
}
const label = (key: string, unit: string) =>
  unit === "month"
    ? new Date(`${key}-01T00:00:00`).toLocaleDateString("en-IN", {
        month: "short",
        year: "2-digit",
      })
    : `${unit === "week" ? "Week of " : ""}${new Date(`${key}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`;

export function RevenueChart({ daily }: { daily: Point[] }) {
  const { unit, points } = bucket(daily);
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(...points.map((p) => p.revenue), 1);
  // A round top value keeps the one gridline readable.
  const step = 10 ** Math.floor(Math.log10(max));
  const top = Math.ceil(max / step) * step;
  const shown = active === null ? null : points[active];
  const move = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const d = e.key === "ArrowRight" ? 1 : -1;
      setActive((a) =>
        Math.min(
          points.length - 1,
          Math.max(0, (a ?? (d > 0 ? -1 : points.length)) + d),
        ),
      );
    }
  };
  if (!points.some((p) => p.revenue))
    return (
      <figure className="m-0">
        <figcaption className="mb-3 text-sm font-medium">
          Revenue by {unit}
        </figcaption>
        <p className="flex h-48 items-center justify-center rounded-lg border border-dashed text-xs text-muted">
          No sales in this period yet.
        </p>
      </figure>
    );
  return (
    <figure className="m-0">
      <figcaption className="mb-3 flex items-baseline justify-between gap-3">
        <span className="text-sm font-medium">Revenue by {unit}</span>
        <span className="text-[11px] text-muted">
          Hover or use ← → for details
        </span>
      </figcaption>
      <div
        role="img"
        aria-label={`Revenue by ${unit}, highest ${rupees(max)}`}
        tabIndex={0}
        onKeyDown={move}
        onBlur={() => setActive(null)}
        onMouseLeave={() => setActive(null)}
        className="relative outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
      >
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center gap-2 text-[10px] text-muted">
          <span>{rupees(top)}</span>
          <span className="h-px flex-1 border-t border-dashed border-stone-200" />
        </div>
        <div
          className="flex h-48 items-end pt-5"
          style={{ gap: points.length > 40 ? 1 : 2 }}
        >
          {points.map((p, i) => (
            <div
              key={p.day}
              onMouseEnter={() => setActive(i)}
              className="flex h-full min-w-0 flex-1 items-end justify-center"
            >
              <div
                className="w-full rounded-t"
                style={{
                  maxWidth: 24,
                  height: `${(p.revenue / top) * 100}%`,
                  minHeight: p.revenue ? 2 : 0,
                  background: MARK,
                  opacity: active === null || active === i ? 1 : 0.45,
                }}
              />
            </div>
          ))}
        </div>
        <div className="h-px bg-stone-300" />
        <div className="mt-1.5 flex justify-between text-[10px] text-muted">
          <span>{label(points[0]?.day || "", unit)}</span>
          <span>{label(points.at(-1)?.day || "", unit)}</span>
        </div>
        {shown && (
          <div
            className="pointer-events-none absolute top-0 z-10 w-44 rounded-lg border bg-white p-2.5 text-[11px] shadow-lg"
            style={{
              left: `clamp(0px, calc(${((active! + 0.5) / points.length) * 100}% - 88px), calc(100% - 176px))`,
            }}
          >
            <p className="font-medium">{label(shown.day, unit)}</p>
            <p className="mt-1 flex justify-between">
              <span className="text-muted">Revenue</span>
              {rupees(shown.revenue)}
            </p>
            <p className="flex justify-between">
              <span className="text-muted">Orders</span>
              {shown.orders}
            </p>
            <p className="flex justify-between">
              <span className="text-muted">Units</span>
              {shown.units}
            </p>
          </div>
        )}
      </div>
      <table className="sr-only">
        <caption>Revenue by {unit}</caption>
        <tbody>
          {points.map((p) => (
            <tr key={p.day}>
              <th>{label(p.day, unit)}</th>
              <td>{rupees(p.revenue)}</td>
              <td>{p.orders} orders</td>
              <td>{p.units} units</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

// Horizontal bars for a ranked breakdown; the value sits at the bar's tip.
export function BarList({
  title,
  rows,
  value,
  format = (n) => String(n),
  empty = "No sales in this period.",
}: {
  title: string;
  rows: { label: string; value: number; hint?: string }[];
  value?: string;
  format?: (n: number) => string;
  empty?: string;
}) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <section className="panel !p-5">
      <h3 className="mb-4 flex justify-between text-sm font-medium">
        {title}
        {value && (
          <span className="text-[11px] font-normal text-muted">{value}</span>
        )}
      </h3>
      {rows.length ? (
        <ul className="space-y-2.5">
          {rows.map((r) => (
            <li
              key={r.label}
              title={r.hint}
              className="grid grid-cols-[minmax(70px,30%)_1fr] items-center gap-3 text-xs"
            >
              <span className="truncate capitalize">{r.label}</span>
              <span className="flex items-center gap-2">
                <span
                  className="h-3 rounded-r"
                  style={{
                    width: `${Math.max(2, (r.value / max) * 78)}%`,
                    background: MARK,
                  }}
                />
                <span className="shrink-0 tabular-nums">{format(r.value)}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-muted">{empty}</p>
      )}
    </section>
  );
}
