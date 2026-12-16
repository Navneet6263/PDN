import { Router } from "express";
import { z } from "zod";
import type { Database } from "./db";
import { body, fail } from "./route-utils";
import { moveStock, productCode, syncProductStock } from "./inventory";

const reason = z.string().trim().min(3, "Give a reason").max(300);
const adjustSchema = z.discriminatedUnion("type", [
  // Signed correction: +5 found in the back room, −2 miscounted.
  z.object({
    type: z.literal("adjustment"),
    quantity: z
      .number()
      .int()
      .min(-100000)
      .max(100000)
      .refine(Boolean, "Enter a quantity other than 0"),
    reason,
  }),
  // Units that can no longer be sold.
  z.object({
    type: z.literal("damage"),
    quantity: z.number().int().min(1).max(100000),
    reason,
  }),
  // Physical count: the shelf now holds exactly this many.
  z.object({
    type: z.literal("count"),
    counted: z.number().int().min(0).max(1000000),
    reason,
  }),
]);
// Spreadsheet stock count: a physical count and/or low-stock level per SKU.
const importSchema = z.object({
  reason,
  apply: z.boolean(),
  rows: z
    .array(
      z.object({
        sku: z.string().trim().toUpperCase().min(1).max(60),
        counted: z.number().int().min(0).max(1000000).nullable(),
        minStock: z.number().int().min(0).max(100000).nullable(),
      }),
    )
    .min(1, "The file has no rows")
    .max(5000, "Import up to 5,000 rows at a time"),
});
const variantSchema = z.object({
  minStock: z.number().int().min(0).max(100000),
});

// Average cost of received units per SKU, for stock value.
async function averageCosts(db: Database) {
  const rows = await db.purchaseItem.findMany({
    where: { receivedQty: { gt: 0 } },
    select: { variantId: true, receivedQty: true, unitCost: true },
  });
  const sums = new Map<string, { units: number; cost: number }>();
  for (const r of rows) {
    const s = sums.get(r.variantId) || { units: 0, cost: 0 };
    s.units += r.receivedQty;
    s.cost += r.receivedQty * Number(r.unitCost);
    sums.set(r.variantId, s);
  }
  return new Map(
    [...sums].map(([id, s]) => [
      id,
      Math.round((s.cost / s.units) * 100) / 100,
    ]),
  );
}

export function inventoryRoutes(db: Database) {
  const router = Router();

  router.get("/inventory/summary", async (_req, res) => {
    const [variants, costs, purchases, moves, products] = await Promise.all([
      db.productVariant.findMany({
        where: { active: true },
        select: {
          id: true,
          onHand: true,
          reserved: true,
          minStock: true,
          product: { select: { price: true } },
        },
      }),
      averageCosts(db),
      db.purchase.findMany({
        where: { status: { not: "draft" } },
        select: {
          status: true,
          total: true,
          amountPaid: true,
          additionalCharges: true,
          items: { select: { receivedQty: true, unitCost: true } },
        },
      }),
      recentMoves(db, undefined, 8),
      db.product.count(),
    ]);
    let units = 0,
      costValue = 0,
      retailValue = 0,
      low = 0,
      out = 0,
      uncosted = 0;
    for (const v of variants) {
      const free = Math.max(0, v.onHand - v.reserved);
      units += v.onHand;
      retailValue += v.onHand * Number(v.product.price);
      const cost = costs.get(v.id);
      if (cost !== undefined) costValue += v.onHand * cost;
      else if (v.onHand) uncosted++;
      if (!free) out++;
      else if (free <= v.minStock) low++;
    }
    res.json({
      products,
      skus: variants.length,
      units,
      reserved: variants.reduce((s, v) => s + v.reserved, 0),
      costValue: Math.round(costValue),
      retailValue: Math.round(retailValue),
      uncosted,
      low,
      out,
      openPurchases: purchases.filter((p) =>
        ["ordered", "partially_received"].includes(p.status),
      ).length,
      vendorDue: Math.round(
        purchases.reduce(
          (s, p) => s + Math.max(0, payable(p) - Number(p.amountPaid)),
          0,
        ),
      ),
      recent: moves,
    });
  });

  router.get("/inventory", async (_req, res) => {
    const [variants, totals, costs] = await Promise.all([
      db.productVariant.findMany({
        include: {
          product: {
            select: {
              id: true,
              number: true,
              name: true,
              image: true,
              category: true,
              price: true,
              published: true,
            },
          },
        },
        orderBy: [{ product: { number: "desc" } }, { createdAt: "asc" }],
      }),
      db.inventoryMove.groupBy({
        by: ["variantId", "type"],
        _sum: { quantity: true },
      }),
      averageCosts(db),
    ]);
    const ledger = new Map<string, Record<string, number>>();
    for (const t of totals) {
      const row = ledger.get(t.variantId) || {};
      row[t.type] = t._sum.quantity || 0;
      ledger.set(t.variantId, row);
    }
    res.json(
      variants.map((v) => ({
        id: v.id,
        sku: v.sku,
        size: v.size,
        color: v.color,
        onHand: v.onHand,
        reserved: v.reserved,
        available: Math.max(0, v.onHand - v.reserved),
        minStock: v.minStock,
        active: v.active,
        averageCost: costs.get(v.id) ?? null,
        totals: ledger.get(v.id) || {},
        product: {
          ...v.product,
          code: productCode(v.product.number),
          price: Number(v.product.price),
        },
      })),
    );
  });

  router.get("/inventory/moves", async (req, res) =>
    res.json(
      await recentMoves(db, undefined, 200, String(req.query.type || "")),
    ),
  );
  router.get("/inventory/:id/moves", async (req, res) =>
    res.json(await recentMoves(db, String(req.params.id), 300)),
  );

  router.post("/inventory/:id/adjust", async (req, res) => {
    const data = body(adjustSchema, req);
    const id = String(req.params.id);
    const actor = res.locals.actor.name as string;
    await db.$transaction(async (tx) => {
      const v = await tx.productVariant.findUnique({ where: { id } });
      if (!v) throw fail("SKU not found.", 404);
      const quantity =
        data.type === "count"
          ? data.counted - v.onHand
          : data.type === "damage"
            ? -data.quantity
            : data.quantity;
      if (!quantity) throw fail("The count matches the stock on hand already.");
      await moveStock(tx, {
        variantId: id,
        type: data.type === "damage" ? "damage" : "adjustment",
        quantity,
        reason:
          data.type === "count"
            ? `Physical count ${data.counted}: ${data.reason}`
            : data.reason,
        actor,
      });
      await syncProductStock(tx, [v.productId]);
    });
    res.json({ ok: true });
  });

  // Preview first (apply: false), then apply the same rows. Only rows that
  // change something are written; rows with problems are skipped.
  router.post("/inventory/import", async (req, res) => {
    const data = body(importSchema, req);
    const actor = res.locals.actor.name as string;
    const result = await db.$transaction(
      async (tx) => {
        const variants = await tx.productVariant.findMany({
          where: { sku: { in: data.rows.map((r) => r.sku) } },
          include: { product: { select: { name: true } } },
        });
        const bySku = new Map(variants.map((v) => [v.sku, v]));
        const seen = new Set<string>();
        const rows = data.rows.map((r) => {
          const v = bySku.get(r.sku);
          const error = !v
            ? "SKU not found"
            : seen.has(r.sku)
              ? "SKU appears twice in the file"
              : r.counted !== null && r.counted < v.reserved
                ? `${v.reserved} units are held for orders`
                : "";
          seen.add(r.sku);
          return {
            sku: r.sku,
            product: v?.product.name || "",
            size: v?.size || "",
            color: v?.color || "",
            onHand: v?.onHand ?? null,
            counted: r.counted,
            change: v && r.counted !== null ? r.counted - v.onHand : 0,
            minStock: v?.minStock ?? null,
            newMinStock:
              v && r.minStock !== null && r.minStock !== v.minStock
                ? r.minStock
                : null,
            error,
            id: v?.id,
            productId: v?.productId,
          };
        });
        if (data.apply) {
          const touched: string[] = [];
          for (const r of rows) {
            if (r.error || !r.id) continue;
            if (r.change) {
              await moveStock(tx, {
                variantId: r.id,
                type: "adjustment",
                quantity: r.change,
                reason: `Stock count import (${r.counted}): ${data.reason}`,
                actor,
              });
              touched.push(r.productId!);
            }
            if (r.newMinStock !== null)
              await tx.productVariant.update({
                where: { id: r.id },
                data: { minStock: r.newMinStock },
              });
          }
          await syncProductStock(tx, touched);
        }
        return rows.map(({ id, productId, ...r }) => r);
      },
      { timeout: 120000 },
    );
    res.json({
      applied: data.apply,
      rows: result,
      changes: result.filter(
        (r) => !r.error && (r.change || r.newMinStock !== null),
      ).length,
      errors: result.filter((r) => r.error).length,
    });
  });

  router.patch("/variants/:id", async (req, res) => {
    const data = body(variantSchema, req);
    res.json(
      await db.productVariant.update({
        where: { id: String(req.params.id) },
        data,
        select: { id: true, minStock: true },
      }),
    );
  });
  return router;
}

// What the store owes a vendor for a purchase. A cancelled purchase owes only
// for what arrived.
export function payable(p: {
  status: string;
  total: unknown;
  additionalCharges: unknown;
  items: { receivedQty: number; unitCost: unknown }[];
}) {
  if (p.status === "draft") return 0;
  if (p.status !== "cancelled") return Number(p.total);
  const received = p.items.reduce(
    (s, i) => s + i.receivedQty * Number(i.unitCost),
    0,
  );
  return received ? received + Number(p.additionalCharges) : 0;
}

async function recentMoves(
  db: Database,
  variantId?: string,
  take = 100,
  type = "",
) {
  const types = [
    "opening",
    "purchase",
    "sale",
    "return",
    "damage",
    "adjustment",
  ];
  const rows = await db.inventoryMove.findMany({
    where: {
      ...(variantId ? { variantId } : {}),
      ...(types.includes(type) ? { type: type as "sale" } : {}),
    },
    include: {
      variant: {
        select: {
          sku: true,
          size: true,
          color: true,
          product: { select: { name: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take,
  });
  return rows.map((m) => ({
    id: m.id,
    type: m.type,
    quantity: m.quantity,
    onHandAfter: m.onHandAfter,
    reason: m.reason,
    actor: m.actor,
    purchaseId: m.purchaseId,
    orderId: m.orderId,
    createdAt: m.createdAt.toISOString(),
    sku: m.variant.sku,
    size: m.variant.size,
    color: m.variant.color,
    product: m.variant.product.name,
  }));
}
