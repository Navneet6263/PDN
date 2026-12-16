// SKU-level stock. Physical units live in ProductVariant.onHand; units held
// by orders that have not shipped yet live in `reserved`. Customers can buy
// onHand − reserved. Every physical change writes an InventoryMove row.
import { Prisma, type StockMoveType } from "../generated/prisma/client";
import type { Database } from "./db";
import { fail } from "./route-utils";

type Tx = Prisma.TransactionClient;
type Db = Database | Tx;

// Carts store "One size" for products without sizes; variants store "".
export const variantSize = (size: string) => (size === "One size" ? "" : size);
export const variantKey = (size: string, color: string) =>
  `${variantSize(size)}|${color}`;
export const productCode = (n: number) => `PRD-${String(n).padStart(4, "0")}`;

const token = (value: string, length: number) =>
  value
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, length);
const sizeToken = (size: string) =>
  !size ? "OS" : /^free\s*size$/i.test(size) ? "FS" : token(size, 6) || "SZ";
export const categoryToken = (code: string, slug: string) =>
  token(code, 4) || token(slug.replace(/[^a-z]/gi, ""), 3) || "GEN";

// WRK-KUR-0007-M, plus a colour part when a product comes in several colours.
export function skuFor(
  category: string,
  number: number,
  size: string,
  color: string,
  multiColor: boolean,
) {
  return [
    "WRK",
    category,
    String(number).padStart(4, "0"),
    sizeToken(size),
    ...(multiColor && color ? [token(color, 3) || "CLR"] : []),
  ].join("-");
}

export async function lockVariants(tx: Tx, ids: string[]) {
  const unique = [...new Set(ids)].sort();
  if (unique.length)
    await tx.$queryRaw`SELECT id FROM "ProductVariant" WHERE id IN (${Prisma.join(unique)}) ORDER BY id FOR UPDATE`;
}

// Product.stock mirrors what shoppers can buy, so listings and sorting keep
// working from one number.
export async function syncProductStock(tx: Db, productIds: string[]) {
  for (const id of new Set(productIds)) {
    const rows = await tx.productVariant.findMany({
      where: { productId: id, active: true },
      select: { onHand: true, reserved: true },
    });
    await tx.product.update({
      where: { id },
      data: {
        stock: rows.reduce((s, v) => s + Math.max(0, v.onHand - v.reserved), 0),
      },
    });
  }
}

// Creates variants for new size/colour combinations, re-activates returning
// ones and deactivates removed ones. Variants are never deleted, so their
// history and SKU stay. Opening stock applies only to variants with no
// stock history yet.
export async function syncVariants(
  tx: Tx,
  productId: string,
  openingStock: Record<string, number>,
  actor: string,
) {
  const product = await tx.product.findUniqueOrThrow({
    where: { id: productId },
    include: { categoryRecord: { select: { code: true, slug: true } } },
  });
  const sizes = product.sizes.length ? product.sizes : [""];
  const colors = product.colors.length ? product.colors : [""];
  const wanted = sizes.flatMap((size) =>
    colors.map((color) => ({ size, color })),
  );
  const existing = await tx.productVariant.findMany({
    where: { productId },
    include: { _count: { select: { moves: true } } },
  });
  const category = categoryToken(
    product.categoryRecord.code,
    product.categoryRecord.slug,
  );
  const taken = new Set(existing.map((v) => v.sku));
  const touched: string[] = [];
  for (const { size, color } of wanted) {
    let variant = existing.find((v) => v.size === size && v.color === color);
    if (!variant) {
      let sku = skuFor(
        category,
        product.number,
        size,
        color,
        colors.length > 1,
      );
      for (let n = 2; taken.has(sku) || (await skuUsed(tx, sku)); n++)
        sku = `${skuFor(category, product.number, size, color, colors.length > 1)}${n}`;
      taken.add(sku);
      variant = {
        ...(await tx.productVariant.create({
          data: { productId, sku, size, color },
        })),
        _count: { moves: 0 },
      };
    } else if (!variant.active)
      await tx.productVariant.update({
        where: { id: variant.id },
        data: { active: true },
      });
    touched.push(variant.id);
    const opening = openingStock[`${size}|${color}`] || 0;
    if (opening > 0 && !variant._count.moves)
      await moveStock(tx, {
        variantId: variant.id,
        type: "opening",
        quantity: opening,
        reason: "Opening stock",
        actor,
      });
  }
  await tx.productVariant.updateMany({
    where: { productId, id: { notIn: touched }, active: true },
    data: { active: false },
  });
  await syncProductStock(tx, [productId]);
}
const skuUsed = async (tx: Tx, sku: string) =>
  Boolean(await tx.productVariant.findUnique({ where: { sku } }));

// The one place physical stock changes. `quantity` is signed: positive adds
// units to the shelf. Sales also release the units they had reserved.
export async function moveStock(
  tx: Tx,
  move: {
    variantId: string;
    type: StockMoveType;
    quantity: number;
    reason?: string;
    actor: string;
    purchaseId?: string;
    orderId?: string;
  },
) {
  await lockVariants(tx, [move.variantId]);
  const v = await tx.productVariant.findUnique({
    where: { id: move.variantId },
  });
  if (!v) throw fail("SKU not found.", 404);
  const onHand = v.onHand + move.quantity;
  const reserved =
    move.type === "sale" ? Math.max(0, v.reserved + move.quantity) : v.reserved;
  if (onHand < 0)
    throw fail(`${v.sku} has only ${v.onHand} units on hand.`, 409);
  if (onHand > 1000000) throw fail("Stock limit reached.", 409);
  if (move.type !== "sale" && move.quantity < 0 && onHand < reserved)
    throw fail(
      `${reserved} units of ${v.sku} are held for orders. At most ${Math.max(0, v.onHand - reserved)} can be removed.`,
      409,
    );
  await tx.productVariant.update({
    where: { id: v.id },
    data: { onHand, reserved },
  });
  await tx.inventoryMove.create({
    data: {
      variantId: v.id,
      type: move.type,
      quantity: move.quantity,
      onHandAfter: onHand,
      reason: move.reason || "",
      actor: move.actor,
      purchaseId: move.purchaseId,
      orderId: move.orderId,
    },
  });
  return v.productId;
}

// Holds units for a new order. Throws when any line is no longer available.
export async function reserveStock(
  tx: Tx,
  lines: { variantId: string; quantity: number }[],
) {
  await lockVariants(
    tx,
    lines.map((l) => l.variantId),
  );
  const need = new Map<string, number>();
  for (const l of lines)
    need.set(l.variantId, (need.get(l.variantId) || 0) + l.quantity);
  const productIds: string[] = [];
  for (const [id, quantity] of need) {
    const v = await tx.productVariant.findUnique({ where: { id } });
    if (!v || !v.active || v.onHand - v.reserved < quantity)
      throw fail("Some items just sold out. Review your bag.", 409);
    await tx.productVariant.update({
      where: { id },
      data: { reserved: { increment: quantity } },
    });
    productIds.push(v.productId);
  }
  await syncProductStock(tx, productIds);
}

type Item = { variantId: string | null; quantity: number };
const tracked = (items: Item[]) =>
  items.filter((i): i is { variantId: string; quantity: number } =>
    Boolean(i.variantId),
  );

// An order was cancelled before it shipped: give its units back.
export async function releaseStock(tx: Tx, items: Item[]) {
  const lines = tracked(items);
  await lockVariants(
    tx,
    lines.map((l) => l.variantId),
  );
  const productIds: string[] = [];
  for (const l of lines) {
    const v = await tx.productVariant.findUnique({
      where: { id: l.variantId },
    });
    if (!v) continue;
    await tx.productVariant.update({
      where: { id: v.id },
      data: { reserved: Math.max(0, v.reserved - l.quantity) },
    });
    productIds.push(v.productId);
  }
  await syncProductStock(tx, productIds);
}

// The parcel left the warehouse: units leave the shelf and the hold ends.
export async function shipStock(
  tx: Tx,
  orderId: string,
  orderNumber: string,
  items: Item[],
  actor: string,
) {
  const productIds: string[] = [];
  for (const l of tracked(items))
    productIds.push(
      await moveStock(tx, {
        variantId: l.variantId,
        type: "sale",
        quantity: -l.quantity,
        reason: `Shipped with order ${orderNumber}`,
        orderId,
        actor,
      }),
    );
  await syncProductStock(tx, productIds);
}

// A shipped order came back. Damaged pieces are booked in and written off,
// so the history shows both the return and the loss.
export async function returnStock(
  tx: Tx,
  orderId: string,
  orderNumber: string,
  items: Item[],
  actor: string,
  restock = true,
) {
  const productIds: string[] = [];
  for (const l of tracked(items)) {
    productIds.push(
      await moveStock(tx, {
        variantId: l.variantId,
        type: "return",
        quantity: l.quantity,
        reason: `Returned from order ${orderNumber}`,
        orderId,
        actor,
      }),
    );
    if (!restock)
      await moveStock(tx, {
        variantId: l.variantId,
        type: "damage",
        quantity: -l.quantity,
        reason: `Came back damaged with order ${orderNumber}`,
        orderId,
        actor,
      });
  }
  await syncProductStock(tx, productIds);
}
