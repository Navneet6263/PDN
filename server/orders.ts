import { randomBytes } from "node:crypto";
import { Prisma } from "../generated/prisma/client";
import { defaultSettings } from "../lib/store-types";
import { cartSchema } from "../lib/shopping";
import {
  codAllowed,
  orderTotals,
  withCoupon,
  transitions,
  type ChargeSettings,
  type Order,
  type OrderStatus,
  type PaymentMethod,
} from "../lib/orders";
import type { Database } from "./db";
import { quoteCart } from "./cart-routes";
import { fail } from "./route-utils";
import { resolveCoupon } from "./coupons";
import {
  releaseStock,
  reserveStock,
  returnStock,
  shipStock,
} from "./inventory";
import type { PaymentProvider } from "./payments";
import type { PaymentResult } from "./payments/types";

type Tx = Prisma.TransactionClient;
// Unpaid online orders hold stock for this long before being released.
export const PAYMENT_WINDOW_MINUTES = 30;

export const orderInclude = {
  // The SKU tells the packer exactly which piece to pick.
  items: { include: { variant: { select: { sku: true } } } },
  payments: { orderBy: { createdAt: "asc" as const } },
  events: { orderBy: { createdAt: "asc" as const } },
} satisfies Prisma.OrderInclude;
type Row = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;
type ListRow = Prisma.OrderGetPayload<{ include: { items: true } }>;

export function serializeOrder(row: Row | ListRow, detail = true): Order {
  const { customerId, idempotencyKey, stockRestored, ...o } = row as Row;
  const refundDue =
    o.paymentStatus === "paid" &&
    (o.status === "cancelled" || o.status === "returned");
  return {
    ...o,
    address: o.address as Order["address"],
    subtotal: Number(o.subtotal),
    shippingFee: Number(o.shippingFee),
    codFee: Number(o.codFee),
    discount: Number(o.discount),
    total: Number(o.total),
    refundDue,
    placedAt: o.placedAt.toISOString(),
    updatedAt: o.updatedAt.toISOString(),
    items: o.items.map((i) => ({
      id: i.id,
      productId: i.productId,
      name: i.name,
      slug: i.slug,
      image: i.image,
      size: i.size,
      color: i.color,
      sku: (i as { variant?: { sku: string } | null }).variant?.sku || "",
      quantity: i.quantity,
      unitPrice: Number(i.unitPrice),
      mrp: Number(i.mrp),
    })),
    payments:
      detail && "payments" in row
        ? row.payments.map((p) => ({
            id: p.id,
            provider: p.provider,
            method: p.method,
            status: p.status,
            amount: Number(p.amount),
            providerPaymentId: p.providerPaymentId,
            failureReason: p.failureReason,
            createdAt: p.createdAt.toISOString(),
          }))
        : undefined,
    events:
      detail && "events" in row
        ? row.events.map((e) => ({
            ...e,
            createdAt: e.createdAt.toISOString(),
          }))
        : undefined,
  };
}

export async function storeSettings(db: Database | Tx) {
  const row = await db.storeSettings.findUnique({ where: { id: "main" } });
  return { ...defaultSettings, ...((row?.content as object) || {}) };
}
export const charges = (s: typeof defaultSettings): ChargeSettings => ({
  shippingFee: s.shippingFee,
  freeShippingAbove: s.freeShippingAbove,
  codEnabled: s.codEnabled,
  codFee: s.codFee,
  codMaxOrder: s.codMaxOrder,
});

const orderNumber = () => {
  const d = new Date();
  const ymd = `${d.getUTCFullYear() % 100}${String(d.getUTCMonth() + 1).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}`;
  // Crockford-style alphabet: no 0/O or 1/I confusion when read over the phone.
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const tail = [...randomBytes(6)]
    .map((b) => alphabet[b % alphabet.length])
    .join("");
  return `TS${ymd}-${tail}`;
};

async function lockProducts(tx: Tx, ids: string[]) {
  if (ids.length)
    await tx.$queryRaw`SELECT id FROM "Product" WHERE id IN (${Prisma.join(ids)}) ORDER BY id FOR UPDATE`;
}

// Conditional update makes the stock return happen exactly once per order.
async function claimStockReturn(tx: Tx, orderId: string) {
  const claimed = await tx.order.updateMany({
    where: { id: orderId, stockRestored: false },
    data: { stockRestored: true },
  });
  return claimed.count > 0;
}

export async function placeOrder(
  db: Database,
  customer: { id: string; name: string; email: string },
  input: {
    address: Order["address"];
    paymentMethod: PaymentMethod;
    idempotencyKey: string;
    couponCode?: string;
  },
  online: PaymentProvider | null,
) {
  const existing = await db.order.findUnique({
    where: {
      customerId_idempotencyKey: {
        customerId: customer.id,
        idempotencyKey: input.idempotencyKey,
      },
    },
    include: orderInclude,
  });
  if (existing) return { order: existing, created: false };
  if (input.paymentMethod === "online" && !online)
    throw fail("Online payment is not available yet. Choose cash on delivery.");
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Customer" WHERE id = ${customer.id} FOR UPDATE`;
    const fresh = await tx.customer.findUniqueOrThrow({
      where: { id: customer.id },
    });
    const cart = cartSchema.parse(fresh.cart);
    if (!cart.length) throw fail("Your bag is empty.", 409);
    await lockProducts(tx, [...new Set(cart.map((i) => i.productId))].sort());
    const quote = await quoteCart(tx, cart);
    if (!quote.valid)
      throw fail(
        "Your bag changed. Check availability and sizes before continuing.",
        409,
      );
    const settings = await storeSettings(tx);
    const coupon = input.couponCode
      ? await resolveCoupon(
          tx,
          input.couponCode,
          customer,
          quote.subtotal,
          true,
        )
      : null;
    const totals = withCoupon(
      orderTotals(quote.subtotal, charges(settings), input.paymentMethod),
      coupon,
    );
    if (input.paymentMethod === "online" && totals.total < 1)
      throw fail(
        "This order total is too low to pay online. Choose cash on delivery.",
      );
    if (
      input.paymentMethod === "cod" &&
      !codAllowed(charges(settings), totals.total)
    )
      throw fail(
        "Cash on delivery is not available for this order. Please pay online.",
      );
    const products = await tx.product.findMany({
      where: { id: { in: cart.map((i) => i.productId) } },
      select: { id: true, originalPrice: true },
    });
    await reserveStock(
      tx,
      quote.lines.map((l) => ({
        variantId: l.variantId!,
        quantity: l.quantity,
      })),
    );
    const cod = input.paymentMethod === "cod";
    const order = await tx.order.create({
      data: {
        number: orderNumber(),
        customerId: customer.id,
        idempotencyKey: input.idempotencyKey,
        email: customer.email,
        customerName: input.address.name,
        phone: input.address.phone,
        address: input.address,
        region: input.address.state,
        status: cod ? "confirmed" : "pending_payment",
        paymentMethod: input.paymentMethod,
        ...totals,
        couponCode: coupon?.code || "",
        items: {
          create: quote.lines.map((l) => ({
            productId: l.productId,
            variantId: l.variantId,
            name: l.name,
            slug: l.slug,
            image: l.image,
            size: l.size,
            color: l.color,
            quantity: l.quantity,
            unitPrice: l.price,
            mrp: Number(
              products.find((p) => p.id === l.productId)?.originalPrice ||
                l.price,
            ),
          })),
        },
        payments: cod
          ? { create: { provider: "cod", method: "cod", amount: totals.total } }
          : undefined,
        events: {
          create: {
            kind: "status",
            status: cod ? "confirmed" : "pending_payment",
            message: cod
              ? "Order placed with cash on delivery."
              : "Order placed. Waiting for online payment.",
            actor: "Customer",
          },
        },
      },
      include: orderInclude,
    });
    await tx.customer.update({
      where: { id: customer.id },
      data: { cart: [], checkout: input.address },
    });
    return { order, created: true };
  });
}

// Opens a new gateway attempt for an order that is still waiting for payment.
export async function startPayment(
  db: Database,
  orderId: string,
  online: PaymentProvider | null,
) {
  if (!online) throw fail("Online payment is not available.");
  const order = await db.order.findUniqueOrThrow({ where: { id: orderId } });
  if (order.status !== "pending_payment" || order.paymentStatus === "paid")
    throw fail("This order is not waiting for payment.", 409);
  const payment = await db.payment.create({
    data: {
      orderId,
      provider: online.id,
      method: "online",
      amount: order.total,
    },
  });
  const settings = await storeSettings(db);
  try {
    const created = await online.create({
      orderNumber: order.number,
      paymentId: payment.id,
      amount: Number(order.total),
      currency: order.currency,
      storeName: settings.storeName,
      customer: {
        name: order.customerName,
        email: order.email,
        phone: order.phone,
      },
    });
    await db.payment.update({
      where: { id: payment.id },
      data: { providerOrderId: created.providerOrderId },
    });
    return created.checkout;
  } catch (error) {
    await db.payment.update({
      where: { id: payment.id },
      data: {
        status: "failed",
        failureReason: (error as Error).message.slice(0, 300),
      },
    });
    throw error;
  }
}

// Applies a verified gateway result. Safe to call repeatedly for the same
// payment (browser callback and webhook can both arrive).
export async function applyPaymentResult(
  db: Database,
  result: PaymentResult,
  actor: string,
) {
  return db.$transaction(async (tx) => {
    const payment = await tx.payment.findUnique({
      where: { providerOrderId: result.providerOrderId },
    });
    if (!payment) throw fail("Payment attempt not found.", 404);
    await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${payment.orderId} FOR UPDATE`;
    const order = await tx.order.findUniqueOrThrow({
      where: { id: payment.orderId },
    });
    if (payment.status === "paid" || payment.status === "refunded")
      return order;
    if (result.status === "pending") return order;
    if (
      result.status === "paid" &&
      result.amount !== undefined &&
      Math.round(result.amount * 100) !==
        Math.round(Number(payment.amount) * 100)
    )
      result = {
        ...result,
        status: "failed",
        reason: `Amount mismatch: gateway reported ${result.amount}, expected ${Number(payment.amount)}`,
      };
    if (result.status === "failed") {
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: "failed",
          failureReason: (result.reason || "Payment failed").slice(0, 300),
        },
      });
      await tx.order.update({
        where: { id: order.id },
        data: {
          events: {
            create: {
              kind: "payment",
              message: `Payment attempt failed: ${result.reason || "declined"}.`,
              actor,
            },
          },
        },
      });
      return order;
    }
    await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: "paid",
        providerPaymentId: result.providerPaymentId,
        failureReason: "",
      },
    });
    const lateAfterCancel = order.status === "cancelled";
    return tx.order.update({
      where: { id: order.id },
      data: {
        paymentStatus: "paid",
        status: order.status === "pending_payment" ? "confirmed" : order.status,
        events: {
          create: {
            kind: "payment",
            status: order.status === "pending_payment" ? "confirmed" : "",
            message: lateAfterCancel
              ? "Payment received after the order was cancelled. Refund this payment."
              : `Payment received (${payment.provider}).`,
            actor,
          },
        },
      },
    });
  });
}

export async function changeStatus(
  db: Database,
  orderId: string,
  next: OrderStatus,
  actor: string,
  note = "",
  options: { restock?: boolean } = {},
) {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${orderId} FOR UPDATE`;
    const order = await tx.order.findUnique({ where: { id: orderId } });
    if (!order) throw fail("Order not found.", 404);
    if (order.status === next) return order;
    if (!transitions[order.status].includes(next))
      throw fail(
        `An order that is ${order.status.replaceAll("_", " ")} cannot become ${next.replaceAll("_", " ")}.`,
        409,
      );
    const items = await tx.orderItem.findMany({
      where: { orderId },
      select: { variantId: true, quantity: true },
    });
    // Cancelling is only possible before shipping, returning only after.
    if (next === "cancelled" && (await claimStockReturn(tx, orderId)))
      await releaseStock(tx, items);
    if (next === "returned" && (await claimStockReturn(tx, orderId)))
      await returnStock(
        tx,
        orderId,
        order.number,
        items,
        actor,
        options.restock !== false,
      );
    if (next === "shipped")
      await shipStock(tx, orderId, order.number, items, actor);
    // Cash collected at the door completes a COD payment.
    const codCollected = next === "delivered" && order.paymentMethod === "cod";
    if (codCollected)
      await tx.payment.updateMany({
        where: { orderId, provider: "cod", status: "pending" },
        data: { status: "paid" },
      });
    return tx.order.update({
      where: { id: orderId },
      data: {
        status: next,
        ...(codCollected ? { paymentStatus: "paid" } : {}),
        events: {
          create: {
            kind: "status",
            status: next,
            message:
              note ||
              (next === "returned" && options.restock === false
                ? "Marked returned. Pieces came back damaged and were not restocked."
                : `Marked ${next.replaceAll("_", " ")}.`),
            actor,
          },
        },
      },
    });
  });
}

// Releases stock held by online orders that were never paid.
export async function expireStaleOrders(db: Database) {
  const cutoff = new Date(Date.now() - PAYMENT_WINDOW_MINUTES * 60000);
  const stale = await db.order.findMany({
    where: {
      status: "pending_payment",
      paymentStatus: { not: "paid" },
      placedAt: { lt: cutoff },
    },
    select: { id: true },
    take: 100,
  });
  for (const { id } of stale)
    await changeStatus(
      db,
      id,
      "cancelled",
      "System",
      "Payment not completed in time. Stock released.",
    ).catch(() => undefined);
  return stale.length;
}

// Lets a customer whose online payment failed keep the order and pay on
// delivery instead. Stock stays reserved; totals pick up the COD fee.
export async function switchToCod(db: Database, orderId: string) {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${orderId} FOR UPDATE`;
    const order = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
    if (order.status !== "pending_payment" || order.paymentStatus === "paid")
      throw fail("This order is not waiting for payment.", 409);
    const settings = charges(await storeSettings(tx));
    const codFee = settings.codFee;
    const total = Math.round((Number(order.total) + codFee) * 100) / 100;
    if (!codAllowed(settings, total))
      throw fail("Cash on delivery is not available for this order.");
    await tx.payment.updateMany({
      where: {
        orderId,
        status: { in: ["pending", "failed"] },
        method: "online",
      },
      data: {
        status: "failed",
        failureReason: "Customer switched to cash on delivery",
      },
    });
    return tx.order.update({
      where: { id: orderId },
      data: {
        paymentMethod: "cod",
        paymentStatus: "pending",
        status: "confirmed",
        codFee,
        total,
        payments: { create: { provider: "cod", method: "cod", amount: total } },
        events: {
          create: {
            kind: "status",
            status: "confirmed",
            message: "Switched to cash on delivery. Order confirmed.",
            actor: "Customer",
          },
        },
      },
    });
  });
}
