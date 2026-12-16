// Admin reports for a date range (India time, both days included). Revenue
// counts orders that went ahead; cancelled and returned orders are
// reported separately.
import { Router } from "express";
import { Prisma } from "../generated/prisma/client";
import type { Database } from "./db";
import { productCode } from "./inventory";
import { payable } from "./inventory-routes";
import { vendorCode } from "./purchase-routes";
import { BOOKED, costs, istDay, range, round } from "./report-utils";

type Bucket = { units: number; revenue: number };
function add<K>(
  map: Map<K, Bucket & Record<string, unknown>>,
  key: K,
  units: number,
  revenue: number,
  extra: Record<string, unknown> = {},
) {
  const b = map.get(key) || { units: 0, revenue: 0, ...extra };
  b.units += units;
  b.revenue += revenue;
  map.set(key, b);
}
const sorted = <T extends { revenue: number; units: number }>(
  m: Map<unknown, T>,
) =>
  [...m.values()]
    .map((v) => ({ ...v, revenue: round(v.revenue) }))
    .sort((a, b) => b.revenue - a.revenue || b.units - a.units);

export function reportRoutes(db: Database) {
  const router = Router();

  router.get("/reports", async (req, res) => {
    const r = range(req);
    const [orders, cost, variants, lastSold, purchases] = await Promise.all([
      db.order.findMany({
        where: { placedAt: { gte: r.start, lt: r.end } },
        select: {
          status: true,
          paymentMethod: true,
          customerId: true,
          region: true,
          total: true,
          discount: true,
          shippingFee: true,
          codFee: true,
          placedAt: true,
          items: {
            select: {
              productId: true,
              variantId: true,
              name: true,
              size: true,
              color: true,
              quantity: true,
              unitPrice: true,
              variant: { select: { sku: true } },
              product: { select: { number: true, category: true } },
            },
          },
        },
        take: 50000,
      }),
      costs(db),
      db.productVariant.findMany({
        include: {
          product: {
            select: {
              id: true,
              number: true,
              name: true,
              category: true,
              price: true,
              published: true,
            },
          },
        },
      }),
      db.$queryRaw<{ productId: string; last: Date }[]>`
        SELECT i."productId", MAX(o."placedAt") AS last
        FROM "OrderItem" i JOIN "Order" o ON o.id = i."orderId"
        WHERE i."productId" IS NOT NULL AND o.status::text IN (${Prisma.join([...BOOKED])})
        GROUP BY 1`,
      db.purchase.findMany({
        where: {
          purchaseDate: { gte: r.start, lt: r.end },
          status: { not: "draft" },
        },
        include: {
          vendor: { select: { id: true, number: true, name: true } },
          items: {
            select: { quantity: true, receivedQty: true, unitCost: true },
          },
        },
      }),
    ]);

    const booked = orders.filter((o) =>
      (BOOKED as readonly string[]).includes(o.status),
    );
    const returned = orders.filter((o) => o.status === "returned");
    const daily = new Map<
      string,
      { day: string; revenue: number; orders: number; units: number }
    >();
    for (let t = r.start.getTime(); t < r.end.getTime(); t += 86400000) {
      const day = istDay(new Date(t));
      daily.set(day, { day, revenue: 0, orders: 0, units: 0 });
    }
    const products = new Map<string, Bucket & Record<string, unknown>>();
    const skus = new Map<string, Bucket & Record<string, unknown>>();
    const categories = new Map<string, Bucket & Record<string, unknown>>();
    const sizes = new Map<string, Bucket & Record<string, unknown>>();
    const payments = new Map<string, Bucket & Record<string, unknown>>();
    const regions = new Map<string, Bucket & Record<string, unknown>>();
    const soldBySku = new Map<string, number>();
    const buyers = new Map<string, number>();
    let units = 0,
      itemRevenue = 0,
      knownCost = 0,
      costedRevenue = 0;
    for (const o of booked) {
      const total = Number(o.total);
      const d = daily.get(istDay(o.placedAt));
      if (d) {
        d.revenue += total;
        d.orders++;
      }
      add(payments, o.paymentMethod, 1, total, { method: o.paymentMethod });
      add(regions, o.region || "Unknown", 1, total, {
        state: o.region || "Unknown",
      });
      if (o.customerId)
        buyers.set(o.customerId, (buyers.get(o.customerId) || 0) + 1);
      for (const i of o.items) {
        const amount = i.quantity * Number(i.unitPrice);
        units += i.quantity;
        itemRevenue += amount;
        if (d) d.units += i.quantity;
        const unitCost = i.variantId ? cost.get(i.variantId) : undefined;
        const lineCost = unitCost === undefined ? null : unitCost * i.quantity;
        if (lineCost !== null) {
          knownCost += lineCost;
          costedRevenue += amount;
        }
        const key = i.productId || `gone:${i.name}`;
        add(products, key, i.quantity, amount, {
          productId: i.productId,
          code: i.product ? productCode(i.product.number) : "",
          name: i.name,
          category: i.product?.category || "",
          cost: 0,
          costedRevenue: 0,
          returns: 0,
        });
        const p = products.get(key)!;
        if (lineCost !== null) {
          p.cost = (p.cost as number) + lineCost;
          p.costedRevenue = (p.costedRevenue as number) + amount;
        }
        if (i.variantId) {
          add(skus, i.variantId, i.quantity, amount, {
            sku: i.variant?.sku || "",
            name: i.name,
            size: i.size,
            color: i.color,
          });
          soldBySku.set(
            i.variantId,
            (soldBySku.get(i.variantId) || 0) + i.quantity,
          );
        }
        add(categories, i.product?.category || "other", i.quantity, amount, {
          category: i.product?.category || "other",
        });
        add(sizes, i.size || "One size", i.quantity, amount, {
          size: i.size || "One size",
        });
      }
    }
    let returnedUnits = 0;
    for (const o of returned)
      for (const i of o.items) {
        returnedUnits += i.quantity;
        const p = products.get(i.productId || `gone:${i.name}`);
        if (p) p.returns = (p.returns as number) + i.quantity;
      }
    const revenue = booked.reduce((s, o) => s + Number(o.total), 0);

    // Stock health per product.
    const last = new Map(lastSold.map((l) => [l.productId, l.last]));
    const stock = new Map<
      string,
      Record<string, unknown> & {
        onHand: number;
        available: number;
        sold: number;
        costValue: number;
        retailValue: number;
        uncosted: number;
      }
    >();
    for (const v of variants) {
      if (!v.active && !v.onHand) continue;
      const s = stock.get(v.productId) || {
        productId: v.productId,
        code: productCode(v.product.number),
        name: v.product.name,
        category: v.product.category,
        published: v.product.published,
        onHand: 0,
        available: 0,
        sold: 0,
        costValue: 0,
        retailValue: 0,
        uncosted: 0,
        lastSold: last.get(v.productId)?.toISOString() || null,
      };
      s.onHand += v.onHand;
      s.available += Math.max(0, v.onHand - v.reserved);
      s.sold += soldBySku.get(v.id) || 0;
      s.retailValue += v.onHand * Number(v.price ?? v.product.price);
      const c = cost.get(v.id);
      if (c !== undefined) s.costValue += v.onHand * c;
      else if (v.onHand) s.uncosted += v.onHand;
      stock.set(v.productId, s);
    }
    const stockRows = [...stock.values()]
      .map((s) => {
        const rate = s.sold / r.days;
        return {
          ...s,
          costValue: Math.round(s.costValue),
          retailValue: Math.round(s.retailValue),
          sellThrough:
            s.sold + s.onHand
              ? Math.round((s.sold / (s.sold + s.onHand)) * 100)
              : 0,
          daysOfCover: rate > 0 ? Math.round(s.available / rate) : null,
        };
      })
      .sort((a, b) => b.retailValue - a.retailValue);

    // Vendors.
    const vendors = new Map<
      string,
      Record<string, unknown> & {
        purchases: number;
        billed: number;
        paid: number;
        units: number;
        received: number;
      }
    >();
    const months = new Map<
      string,
      { month: string; billed: number; paid: number }
    >();
    for (const p of purchases) {
      const v = vendors.get(p.vendorId) || {
        vendorId: p.vendorId,
        code: vendorCode(p.vendor.number),
        name: p.vendor.name,
        purchases: 0,
        billed: 0,
        paid: 0,
        units: 0,
        received: 0,
      };
      const bill = payable(p);
      v.purchases++;
      v.billed += bill;
      v.paid += Number(p.amountPaid);
      v.units += p.items.reduce((s, i) => s + i.quantity, 0);
      v.received += p.items.reduce((s, i) => s + i.receivedQty, 0);
      vendors.set(p.vendorId, v);
      const month = istDay(p.purchaseDate).slice(0, 7);
      const m = months.get(month) || { month, billed: 0, paid: 0 };
      m.billed += bill;
      m.paid += Number(p.amountPaid);
      months.set(month, m);
    }

    res.json({
      range: { from: r.from, to: r.to, days: r.days },
      sales: {
        revenue: round(revenue),
        orders: booked.length,
        units,
        averageOrder: booked.length ? round(revenue / booked.length) : 0,
        itemRevenue: round(itemRevenue),
        discount: round(booked.reduce((s, o) => s + Number(o.discount), 0)),
        shipping: round(
          booked.reduce(
            (s, o) => s + Number(o.shippingFee) + Number(o.codFee),
            0,
          ),
        ),
        customers: buyers.size,
        repeatCustomers: [...buyers.values()].filter((n) => n > 1).length,
        cancelled: orders.filter((o) => o.status === "cancelled").length,
        awaitingPayment: orders.filter((o) => o.status === "pending_payment")
          .length,
        returnedOrders: returned.length,
        returnedUnits,
        returnRate:
          units + returnedUnits
            ? round((returnedUnits / (units + returnedUnits)) * 100)
            : 0,
        // Margin on the part of sales whose purchase cost is known.
        costOfGoods: round(knownCost),
        grossMargin: round(costedRevenue - knownCost),
        marginPercent: costedRevenue
          ? round(((costedRevenue - knownCost) / costedRevenue) * 100)
          : null,
        costCoverage: itemRevenue
          ? Math.round((costedRevenue / itemRevenue) * 100)
          : 0,
      },
      daily: [...daily.values()].map((d) => ({
        ...d,
        revenue: round(d.revenue),
      })),
      products: sorted(products).map((p) => ({
        ...p,
        cost: round(p.cost as number),
        margin: (p.costedRevenue as number)
          ? round((p.costedRevenue as number) - (p.cost as number))
          : null,
      })),
      skus: sorted(skus),
      categories: sorted(categories),
      sizes: sorted(sizes),
      payments: sorted(payments),
      regions: sorted(regions),
      stock: stockRows,
      vendors: [...vendors.values()]
        .map((v) => ({
          ...v,
          billed: round(v.billed),
          paid: round(v.paid),
          due: round(Math.max(0, v.billed - v.paid)),
        }))
        .sort((a, b) => b.billed - a.billed),
      purchaseMonths: [...months.values()]
        .map((m) => ({ ...m, billed: round(m.billed), paid: round(m.paid) }))
        .sort((a, b) => a.month.localeCompare(b.month)),
    });
  });

  return router;
}
