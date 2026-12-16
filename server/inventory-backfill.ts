// One-time move from product-level stock to SKU-level stock. Runs on API
// start and after catalog scripts; products that already have variants are
// skipped, so it is safe to run any number of times.
import type { Database } from "./db";
import {
  moveStock,
  syncProductStock,
  syncVariants,
  variantSize,
} from "./inventory";

// Orders that hold stock but have not left the warehouse.
const UNSHIPPED = ["pending_payment", "confirmed", "packed"] as const;

export async function ensureVariants(db: Database) {
  const products = await db.product.findMany({
    where: { variants: { none: {} } },
    select: { id: true, stock: true },
  });
  for (const product of products)
    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Product" WHERE id = ${product.id} FOR UPDATE`;
      if (await tx.productVariant.count({ where: { productId: product.id } }))
        return;
      await syncVariants(tx, product.id, {}, "System");
      const variants = await tx.productVariant.findMany({
        where: { productId: product.id },
        orderBy: { sku: "asc" },
      });
      const find = (size: string, color: string) =>
        variants.find((v) => v.size === variantSize(size) && v.color === color);
      // Link every past order line to its SKU so returns restock correctly.
      const items = await tx.orderItem.findMany({
        where: { productId: product.id, variantId: null },
        include: { order: { select: { status: true } } },
      });
      const held = new Map<string, number>();
      for (const item of items) {
        const v = find(item.size, item.color);
        if (!v) continue;
        await tx.orderItem.update({
          where: { id: item.id },
          data: { variantId: v.id },
        });
        if ((UNSHIPPED as readonly string[]).includes(item.order.status))
          held.set(v.id, (held.get(v.id) || 0) + item.quantity);
      }
      // Product.stock counted only free units; split them evenly across
      // sizes and add back what open orders hold.
      const free = Math.max(0, product.stock);
      for (const [index, v] of variants.entries()) {
        const share =
          Math.floor(free / variants.length) +
          (index < free % variants.length ? 1 : 0);
        const reserved = held.get(v.id) || 0;
        if (share + reserved > 0)
          await moveStock(tx, {
            variantId: v.id,
            type: "opening",
            quantity: share + reserved,
            reason:
              "Opening stock carried over from the product-level count. Check the per-size counts.",
            actor: "System",
          });
        if (reserved)
          await tx.productVariant.update({
            where: { id: v.id },
            data: { reserved },
          });
      }
      await syncProductStock(tx, [product.id]);
    });
  return products.length;
}
