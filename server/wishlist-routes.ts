import { Router } from "express";
import { z } from "zod";
import type { Database } from "./db";
import { body } from "./route-utils";

export const WISHLIST_LIMIT = 100;
const idsSchema = z.object({
  ids: z.array(z.string().min(1).max(100)).min(1).max(WISHLIST_LIMIT),
});

// Saved products for a signed-in shopper. Adding also merges a guest's
// browser wishlist after sign-in. Each change locks the customer row so two
// tabs cannot overwrite each other's hearts.
export function wishlistRoutes(db: Database) {
  const router = Router();
  async function update(id: string, next: (saved: string[]) => string[]) {
    return db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Customer" WHERE id = ${id} FOR UPDATE`;
      const { wishlist } = await tx.customer.findUniqueOrThrow({
        where: { id },
        select: { wishlist: true },
      });
      const wanted = next(wishlist);
      // Keep only products that still exist, in the order given.
      const live = new Set(
        (
          await tx.product.findMany({
            where: { id: { in: wanted } },
            select: { id: true },
          })
        ).map((p) => p.id),
      );
      const saved = wanted.filter((p) => live.has(p)).slice(0, WISHLIST_LIMIT);
      await tx.customer.update({ where: { id }, data: { wishlist: saved } });
      return saved;
    });
  }
  router.get("/wishlist", (_req, res) =>
    res.json(res.locals.customer.wishlist),
  );
  router.post("/wishlist", async (req, res) => {
    const { ids } = body(idsSchema, req);
    res.json(
      await update(res.locals.customer.id, (saved) => [
        ...new Set([...ids, ...saved]),
      ]),
    );
  });
  router.delete("/wishlist/:productId", async (req, res) => {
    const gone = String(req.params.productId);
    res.json(
      await update(res.locals.customer.id, (saved) =>
        saved.filter((p) => p !== gone),
      ),
    );
  });
  return router;
}
