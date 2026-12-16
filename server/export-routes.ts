// Line-level data for spreadsheets: order lines and stock history.
import { Router } from "express";
import type { Database } from "./db";
import { purchaseCode } from "./purchase-routes";
import { istDay, range, round } from "./report-utils";

export function exportRoutes(db: Database) {
  const router = Router();
  // Every order line in the range, for spreadsheets.
  router.get("/reports/sales-lines", async (req, res) => {
    const r = range(req);
    const rows = await db.orderItem.findMany({
      where: { order: { placedAt: { gte: r.start, lt: r.end } } },
      include: {
        order: {
          select: {
            number: true,
            placedAt: true,
            status: true,
            paymentMethod: true,
            paymentStatus: true,
            region: true,
            couponCode: true,
          },
        },
        variant: { select: { sku: true } },
      },
      orderBy: { order: { placedAt: "asc" } },
      take: 100000,
    });
    res.json(
      rows.map((i) => ({
        order: i.order.number,
        date: istDay(i.order.placedAt),
        status: i.order.status,
        payment: i.order.paymentMethod,
        paymentStatus: i.order.paymentStatus,
        state: i.order.region,
        coupon: i.order.couponCode,
        sku: i.variant?.sku || "",
        product: i.name,
        size: i.size,
        color: i.color,
        quantity: i.quantity,
        unitPrice: Number(i.unitPrice),
        amount: round(i.quantity * Number(i.unitPrice)),
      })),
    );
  });

  // Stock history in the range, for spreadsheets.
  router.get("/reports/moves", async (req, res) => {
    const r = range(req);
    const rows = await db.inventoryMove.findMany({
      where: { createdAt: { gte: r.start, lt: r.end } },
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
      orderBy: { createdAt: "asc" },
      take: 100000,
    });
    const purchaseIds = [
      ...new Set(rows.map((m) => m.purchaseId).filter(Boolean)),
    ] as string[];
    const orderIds = [
      ...new Set(rows.map((m) => m.orderId).filter(Boolean)),
    ] as string[];
    const [pos, ords] = await Promise.all([
      db.purchase.findMany({
        where: { id: { in: purchaseIds } },
        select: { id: true, number: true },
      }),
      db.order.findMany({
        where: { id: { in: orderIds } },
        select: { id: true, number: true },
      }),
    ]);
    const po = new Map(pos.map((p) => [p.id, purchaseCode(p.number)]));
    const ord = new Map(ords.map((o) => [o.id, o.number]));
    res.json(
      rows.map((m) => ({
        date: m.createdAt.toISOString(),
        type: m.type,
        sku: m.variant.sku,
        product: m.variant.product.name,
        size: m.variant.size,
        color: m.variant.color,
        quantity: m.quantity,
        onHandAfter: m.onHandAfter,
        reference:
          (m.purchaseId && po.get(m.purchaseId)) ||
          (m.orderId && ord.get(m.orderId)) ||
          "",
        reason: m.reason,
        by: m.actor,
      })),
    );
  });
  return router;
}
