import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Prisma } from "../generated/prisma/client";
import type { Product } from "../lib/types";
import { syncVariants } from "./inventory";
export function openDatabase(url = process.env.DATABASE_URL) {
  if (!url)
    throw new Error(
      "Set DATABASE_URL in .env to your PostgreSQL connection string.",
    );
  const schema = new URL(url).searchParams.get("schema") || "public";
  // Prisma's local PGlite server has one underlying connection. Queue local
  // queries instead of opening competing pool connections to it.
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(
    new URL(url).hostname,
  );
  return new PrismaClient({
    adapter: new PrismaPg(
      {
        connectionString: url,
        max: local ? 1 : 10,
        connectionTimeoutMillis: 10000,
        // Raw SQL (row locks) must resolve tables in the same schema as model queries.
        ...(schema === "public"
          ? {}
          : { options: `-c search_path="${schema}"` }),
      },
      { schema },
    ),
  });
}
export type Database = ReturnType<typeof openDatabase>;
const include = {
  packageContents: { orderBy: { position: "asc" as const } },
  variants: {
    orderBy: [{ createdAt: "asc" as const }, { sku: "asc" as const }],
  },
};
type Row = Prisma.ProductGetPayload<{ include: typeof include }>;
function serialize(row: Row, admin = false): Product {
  const { createdAt, updatedAt, packageContents, variants, ...p } = row;
  return {
    ...p,
    variants: variants
      .filter((v) => admin || v.active)
      .map((v) => ({
        id: v.id,
        sku: v.sku,
        size: v.size,
        color: v.color,
        available: Math.max(0, v.onHand - v.reserved),
        ...(admin
          ? {
              onHand: v.onHand,
              reserved: v.reserved,
              minStock: v.minStock,
              active: v.active,
            }
          : {}),
      })),
    price: Number(p.price),
    originalPrice: Number(p.originalPrice),
    packageContents: packageContents.map(({ name, quantity }) => ({
      name,
      quantity,
    })),
  };
}
export async function readProducts(
  db: Database,
  admin = false,
  ids?: string[],
): Promise<Product[]> {
  const products = (
    await db.product.findMany({
      where: {
        ...(admin ? {} : { published: true, categoryRecord: { active: true } }),
        ...(ids ? { id: { in: ids } } : {}),
      },
      include,
      orderBy: { createdAt: "desc" },
    })
  ).map((row) => serialize(row, admin));
  if (admin) return products;
  const ratings = await db.review.groupBy({
    by: ["productId"],
    where: { productId: { in: products.map((p) => p.id) } },
    _avg: { rating: true },
    _count: true,
  });
  const summary = new Map(ratings.map((r) => [r.productId, r]));
  // Units sold in orders that went ahead; powers the Bestsellers row.
  const sales = await db.orderItem.groupBy({
    by: ["productId"],
    where: {
      productId: { in: products.map((p) => p.id) },
      order: {
        status: {
          in: [
            "confirmed",
            "packed",
            "shipped",
            "out_for_delivery",
            "delivered",
          ],
        },
      },
    },
    _sum: { quantity: true },
  });
  const sold = new Map(sales.map((r) => [r.productId, r._sum.quantity || 0]));
  return products.map((p) => ({
    ...p,
    sold: sold.get(p.id) || 0,
    reviewCount: summary.get(p.id)?._count || 0,
    ratingAverage: summary.get(p.id)?._avg.rating || null,
  }));
}
export async function readProduct(
  db: Database,
  slug: string,
): Promise<Product | null> {
  const p = await db.product.findFirst({
    where: { slug, published: true, categoryRecord: { active: true } },
    include,
  });
  return p ? serialize(p) : null;
}
export async function saveProduct(
  db: Database,
  data: Omit<Product, "id" | "stock" | "number" | "variants"> & {
    openingStock?: Record<string, number>;
  },
  actor: string,
  id?: string,
) {
  // Product fields, package items and SKUs change in one transaction.
  const { packageContents, openingStock = {}, ...fields } = data;
  const items = packageContents.map((item, position) => ({
    ...item,
    position,
  }));
  return db.$transaction(async (tx) => {
    const p = id
      ? await tx.product.update({
          where: { id },
          data: {
            ...fields,
            packageContents: { deleteMany: {}, create: items },
          },
        })
      : await tx.product.create({
          data: { ...fields, packageContents: { create: items } },
        });
    await syncVariants(tx, p.id, openingStock, actor);
    return serialize(
      await tx.product.findUniqueOrThrow({ where: { id: p.id }, include }),
      true,
    );
  });
}
