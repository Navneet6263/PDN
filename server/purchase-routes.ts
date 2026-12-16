import { Router } from "express";
import { z } from "zod";
import type { Prisma } from "../generated/prisma/client";
import type { Database } from "./db";
import { body, fail } from "./route-utils";
import { moveStock, syncProductStock } from "./inventory";
import { payable } from "./inventory-routes";
import { imageSchema } from "./validation";

const text = (max: number) => z.string().trim().max(max);
const money = z.number().min(0).max(100000000);
const vendorSchema = z.object({
  name: text(120).min(2),
  contactPerson: text(120).default(""),
  mobile: text(20).regex(/^[0-9+\-\s]{10,20}$/, "Enter a valid mobile number"),
  whatsapp: z
    .union([z.literal(""), text(20).regex(/^[0-9+\-\s]{10,20}$/)])
    .default(""),
  address: text(500).default(""),
  gstNumber: z
    .union([
      z.literal(""),
      z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^[0-9A-Z]{15}$/, "GST number has 15 letters and digits"),
    ])
    .default(""),
  remarks: text(1000).default(""),
  active: z.boolean().default(true),
});
const purchaseSchema = z.object({
  vendorId: z.string().min(1),
  purchaseDate: z.iso.date(),
  invoiceNumber: text(60).default(""),
  invoiceUrl: z.union([z.literal(""), imageSchema]).default(""),
  status: z.enum(["draft", "ordered"]).default("ordered"),
  additionalCharges: money.default(0),
  notes: text(1000).default(""),
  items: z
    .array(
      z.object({
        variantId: z.string().min(1),
        quantity: z.number().int().min(1).max(100000),
        unitCost: money,
      }),
    )
    .min(1, "Add at least one item")
    .max(200),
});
const receiveSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string().min(1),
        quantity: z.number().int().min(0).max(100000),
      }),
    )
    .min(1),
});

export const vendorCode = (n: number) => `VND-${String(n).padStart(3, "0")}`;
export const purchaseCode = (n: number) => `PO-${String(n).padStart(4, "0")}`;
const round = (n: number) => Math.round(n * 100) / 100;

const purchaseInclude = {
  vendor: { select: { id: true, number: true, name: true } },
  items: {
    include: {
      variant: {
        select: {
          sku: true,
          size: true,
          color: true,
          product: { select: { id: true, name: true, image: true } },
        },
      },
    },
    orderBy: { id: "asc" as const },
  },
} satisfies Prisma.PurchaseInclude;
type PurchaseRow = Prisma.PurchaseGetPayload<{
  include: typeof purchaseInclude;
}>;

function serializePurchase(p: PurchaseRow) {
  const due = payable(p);
  const paid = Number(p.amountPaid);
  return {
    id: p.id,
    number: p.number,
    code: purchaseCode(p.number),
    vendor: { ...p.vendor, code: vendorCode(p.vendor.number) },
    purchaseDate: p.purchaseDate.toISOString().slice(0, 10),
    invoiceNumber: p.invoiceNumber,
    invoiceUrl: p.invoiceUrl,
    status: p.status,
    additionalCharges: Number(p.additionalCharges),
    total: Number(p.total),
    payable: round(due),
    amountPaid: paid,
    paymentStatus:
      due <= 0
        ? "none"
        : paid >= due
          ? "paid"
          : paid > 0
            ? "partial"
            : "unpaid",
    notes: p.notes,
    createdBy: p.createdBy,
    createdAt: p.createdAt.toISOString(),
    quantity: p.items.reduce((s, i) => s + i.quantity, 0),
    receivedQty: p.items.reduce((s, i) => s + i.receivedQty, 0),
    items: p.items.map((i) => ({
      id: i.id,
      variantId: i.variantId,
      sku: i.variant.sku,
      size: i.variant.size,
      color: i.variant.color,
      product: i.variant.product,
      quantity: i.quantity,
      receivedQty: i.receivedQty,
      unitCost: Number(i.unitCost),
    })),
  };
}

export function purchaseRoutes(db: Database) {
  const router = Router();

  router.get("/vendors", async (_req, res) => {
    const vendors = await db.vendor.findMany({
      include: {
        purchases: {
          select: {
            status: true,
            total: true,
            amountPaid: true,
            additionalCharges: true,
            purchaseDate: true,
            items: { select: { receivedQty: true, unitCost: true } },
          },
        },
      },
      orderBy: [{ active: "desc" }, { name: "asc" }],
    });
    res.json(
      vendors.map(({ purchases, ...v }) => {
        const billed = purchases.reduce((s, p) => s + payable(p), 0);
        const paid = purchases.reduce(
          (s, p) => s + (p.status === "draft" ? 0 : Number(p.amountPaid)),
          0,
        );
        return {
          ...v,
          code: vendorCode(v.number),
          purchases: purchases.filter((p) => p.status !== "draft").length,
          totalPurchased: round(billed),
          due: round(Math.max(0, billed - paid)),
          lastPurchase:
            purchases
              .map((p) => p.purchaseDate.toISOString().slice(0, 10))
              .sort()
              .at(-1) || null,
        };
      }),
    );
  });
  router.post("/vendors", async (req, res) => {
    const v = await db.vendor.create({ data: body(vendorSchema, req) });
    res.status(201).json({ ...v, code: vendorCode(v.number) });
  });
  router.put("/vendors/:id", async (req, res) => {
    const v = await db.vendor.update({
      where: { id: String(req.params.id) },
      data: body(vendorSchema, req),
    });
    res.json({ ...v, code: vendorCode(v.number) });
  });
  router.delete("/vendors/:id", async (req, res) => {
    const id = String(req.params.id);
    if (await db.purchase.count({ where: { vendorId: id } }))
      throw fail(
        "This vendor has purchases on record. Mark the vendor inactive instead.",
        409,
      );
    await db.vendor.delete({ where: { id } });
    res.json({ ok: true });
  });

  router.get("/purchases", async (req, res) => {
    const status = String(req.query.status || "");
    const vendorId = String(req.query.vendorId || "");
    const rows = await db.purchase.findMany({
      where: {
        ...(status ? { status: status as "ordered" } : {}),
        ...(vendorId ? { vendorId } : {}),
      },
      include: purchaseInclude,
      orderBy: [{ purchaseDate: "desc" }, { number: "desc" }],
      take: 500,
    });
    res.json(rows.map(serializePurchase));
  });
  router.get("/purchases/:id", async (req, res) => {
    const row = await db.purchase.findUnique({
      where: { id: String(req.params.id) },
      include: purchaseInclude,
    });
    if (!row) throw fail("Purchase not found.", 404);
    res.json(serializePurchase(row));
  });

  async function checkLines(
    tx: Prisma.TransactionClient,
    data: z.infer<typeof purchaseSchema>,
  ) {
    const vendor = await tx.vendor.findUnique({ where: { id: data.vendorId } });
    if (!vendor) throw fail("Choose a vendor.");
    const ids = [...new Set(data.items.map((i) => i.variantId))];
    if (ids.length !== data.items.length)
      throw fail("Each SKU can appear only once. Combine the quantities.");
    if (
      (await tx.productVariant.count({ where: { id: { in: ids } } })) !==
      ids.length
    )
      throw fail("Some SKUs no longer exist. Choose them again.");
    const itemCost = data.items.reduce(
      (s, i) => s + Math.round(i.unitCost * 100) * i.quantity,
      0,
    );
    return round(itemCost / 100 + data.additionalCharges);
  }

  router.post("/purchases", async (req, res) => {
    const data = body(purchaseSchema, req);
    const row = await db.$transaction(async (tx) => {
      const total = await checkLines(tx, data);
      return tx.purchase.create({
        data: {
          ...data,
          purchaseDate: new Date(data.purchaseDate),
          total,
          createdBy: res.locals.actor.name,
          items: { create: data.items },
        },
        include: purchaseInclude,
      });
    });
    res.status(201).json(serializePurchase(row));
  });
  router.put("/purchases/:id", async (req, res) => {
    const data = body(purchaseSchema, req);
    const id = String(req.params.id);
    const row = await db.$transaction(async (tx) => {
      const current = await lockPurchase(tx, id);
      if (
        current.status === "cancelled" ||
        current.items.some((i) => i.receivedQty)
      )
        throw fail(
          "Stock has already been received or the purchase is cancelled, so its items cannot change.",
          409,
        );
      const total = await checkLines(tx, data);
      if (Number(current.amountPaid) > total)
        throw fail("The new total is less than the amount already paid.", 409);
      return tx.purchase.update({
        where: { id },
        data: {
          ...data,
          purchaseDate: new Date(data.purchaseDate),
          total,
          items: { deleteMany: {}, create: data.items },
        },
        include: purchaseInclude,
      });
    });
    res.json(serializePurchase(row));
  });

  // Stock goes up only here, when goods actually arrive.
  router.post("/purchases/:id/receive", async (req, res) => {
    const data = body(receiveSchema, req);
    const id = String(req.params.id);
    const actor = res.locals.actor.name as string;
    const row = await db.$transaction(async (tx) => {
      const p = await lockPurchase(tx, id);
      if (!["draft", "ordered", "partially_received"].includes(p.status))
        throw fail(`This purchase is ${p.status.replace("_", " ")}.`, 409);
      const productIds: string[] = [];
      let units = 0;
      for (const line of data.items) {
        if (!line.quantity) continue;
        const item = p.items.find((i) => i.id === line.id);
        if (!item) throw fail("Item not found on this purchase.", 404);
        if (item.receivedQty + line.quantity > item.quantity)
          throw fail(
            `Only ${item.quantity - item.receivedQty} more units of ${item.variant.sku} are expected.`,
            409,
          );
        await tx.purchaseItem.update({
          where: { id: item.id },
          data: { receivedQty: { increment: line.quantity } },
        });
        productIds.push(
          await moveStock(tx, {
            variantId: item.variantId,
            type: "purchase",
            quantity: line.quantity,
            reason: `Received on ${purchaseCode(p.number)}${p.invoiceNumber ? ` (invoice ${p.invoiceNumber})` : ""}`,
            purchaseId: p.id,
            actor,
          }),
        );
        units += line.quantity;
      }
      if (!units) throw fail("Enter the quantity that arrived.");
      await syncProductStock(tx, productIds);
      const items = await tx.purchaseItem.findMany({
        where: { purchaseId: id },
      });
      const complete = items.every((i) => i.receivedQty >= i.quantity);
      return tx.purchase.update({
        where: { id },
        data: { status: complete ? "received" : "partially_received" },
        include: purchaseInclude,
      });
    });
    res.json(serializePurchase(row));
  });

  router.post("/purchases/:id/status", async (req, res) => {
    const { status } = body(
      z.object({ status: z.enum(["ordered", "cancelled"]) }),
      req,
    );
    const id = String(req.params.id);
    const row = await db.$transaction(async (tx) => {
      const p = await lockPurchase(tx, id);
      if (status === "ordered" && p.status !== "draft")
        throw fail("Only a draft can be marked as ordered.", 409);
      if (
        status === "cancelled" &&
        ["received", "cancelled"].includes(p.status)
      )
        throw fail(`This purchase is already ${p.status}.`, 409);
      // Units already received stay in stock; the rest will not arrive.
      return tx.purchase.update({
        where: { id },
        data: { status },
        include: purchaseInclude,
      });
    });
    res.json(serializePurchase(row));
  });

  router.post("/purchases/:id/payment", async (req, res) => {
    const { amountPaid } = body(z.object({ amountPaid: money }), req);
    const id = String(req.params.id);
    const row = await db.$transaction(async (tx) => {
      const p = await lockPurchase(tx, id);
      if (amountPaid > payable(p) + 0.001)
        throw fail(
          `Paid amount cannot be more than the amount owed (₹${round(payable(p))}).`,
        );
      return tx.purchase.update({
        where: { id },
        data: { amountPaid: round(amountPaid) },
        include: purchaseInclude,
      });
    });
    res.json(serializePurchase(row));
  });
  return router;
}

async function lockPurchase(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT id FROM "Purchase" WHERE id = ${id} FOR UPDATE`;
  const p = await tx.purchase.findUnique({
    where: { id },
    include: purchaseInclude,
  });
  if (!p) throw fail("Purchase not found.", 404);
  return p;
}
