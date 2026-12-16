// Shared by reports and exports: India-time date ranges and purchase costs.
import type { Request } from "express";
import type { Database } from "./db";
import { fail } from "./route-utils";

export const IST = "Asia/Kolkata";
export const BOOKED = [
  "confirmed",
  "packed",
  "shipped",
  "out_for_delivery",
  "delivered",
] as const;
export const istDay = (d: Date) =>
  d.toLocaleDateString("en-CA", { timeZone: IST });
export const round = (n: number) => Math.round(n * 100) / 100;

export function range(req: Request) {
  const valid = (v: unknown) =>
    typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "";
  const today = istDay(new Date());
  const to = valid(req.query.to) || today;
  const from =
    valid(req.query.from) ||
    istDay(
      new Date(new Date(`${to}T12:00:00+05:30`).getTime() - 29 * 86400000),
    );
  const start = new Date(`${from}T00:00:00+05:30`);
  const end = new Date(new Date(`${to}T00:00:00+05:30`).getTime() + 86400000);
  if (
    Number.isNaN(start.getTime()) ||
    Number.isNaN(end.getTime()) ||
    start >= end
  )
    throw fail("Choose a valid date range.");
  const days = Math.round((end.getTime() - start.getTime()) / 86400000);
  if (days > 1100) throw fail("Choose a range of up to three years.");
  return { from, to, start, end, days };
}

// Average purchase cost of received units per SKU.
export async function costs(db: Database) {
  const rows = await db.purchaseItem.findMany({
    where: { receivedQty: { gt: 0 } },
    select: { variantId: true, receivedQty: true, unitCost: true },
  });
  const sums = new Map<string, [number, number]>();
  for (const r of rows) {
    const s = sums.get(r.variantId) || [0, 0];
    s[0] += r.receivedQty;
    s[1] += r.receivedQty * Number(r.unitCost);
    sums.set(r.variantId, s);
  }
  return new Map([...sums].map(([id, [units, cost]]) => [id, cost / units]));
}
