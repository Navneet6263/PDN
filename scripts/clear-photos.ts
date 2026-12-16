// Takes the launch photos off the live store so fresh ones can be added from
// the admin panel:
//   - every product becomes a draft (name, price, sizes and text are kept;
//     replace the photos in Admin → Products, then publish again),
//   - every banner (hero and promotion) is deleted,
//   - category photos and the fallback hero photo (Settings) are cleared,
//     so the hero stays hidden until a new hero banner is added.
// Orders are untouched: each order line keeps its own name and photo.
//
//   npx tsx scripts/clear-photos.ts         show what would change, change nothing
//   npx tsx scripts/clear-photos.ts --yes   make the changes
//
// Take a database backup first (pg_dump).
import "dotenv/config";
import { Prisma } from "../generated/prisma/client";
import { openDatabase } from "../server/db";

const apply = process.argv.includes("--yes");
const db = openDatabase();
try {
  const [live, drafts, banners, categories, settings] = await Promise.all([
    db.product.findMany({
      where: { published: true },
      select: { name: true },
      orderBy: { name: "asc" },
    }),
    db.product.count({ where: { published: false } }),
    db.banner.findMany({
      select: { slot: true, title: true },
      orderBy: [{ slot: "asc" }, { position: "asc" }],
    }),
    db.storeCategory.findMany({
      where: { image: { not: "" } },
      select: { label: true },
    }),
    db.storeSettings.findUnique({ where: { id: "main" } }),
  ]);
  const content = (settings?.content ?? {}) as Record<string, unknown>;
  const heroImage =
    typeof content.heroImage === "string" ? content.heroImage : "";
  console.log(`Products to move to draft (${live.length}):`);
  for (const p of live) console.log(`  - ${p.name}`);
  console.log(`Products already in draft: ${drafts}`);
  console.log(`Banners to delete (${banners.length}):`);
  for (const b of banners) console.log(`  - [${b.slot}] ${b.title}`);
  console.log(
    `Category photos to clear (${categories.length}): ${categories.map((c) => c.label).join(", ") || "none"}`,
  );
  console.log(`Fallback hero photo to clear: ${heroImage || "none"}`);
  if (!apply) {
    console.log("\nNothing changed. Run again with --yes to apply.");
  } else {
    const [products, removed, cleared] = await db.$transaction([
      db.product.updateMany({
        where: { published: true },
        data: { published: false },
      }),
      db.banner.deleteMany({}),
      db.storeCategory.updateMany({
        where: { image: { not: "" } },
        data: { image: "" },
      }),
      // Always store an empty value: an absent key would fall back to the
      // built-in default photo.
      db.storeSettings.upsert({
        where: { id: "main" },
        update: {
          content: { ...content, heroImage: "" } as Prisma.InputJsonObject,
        },
        create: { id: "main", content: { heroImage: "" } },
      }),
    ]);
    console.log(
      `\nDone: ${products.count} products moved to draft, ${removed.count} banners deleted, ${cleared.count} category photos cleared, hero photo cleared.`,
    );
  }
} finally {
  await db.$disconnect();
}
