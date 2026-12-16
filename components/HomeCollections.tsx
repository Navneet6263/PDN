import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { money, type Product } from "@/lib/types";
import { altPhoto } from "@/lib/home-picks";
import type { Storefront } from "@/lib/store-types";
import { SectionTitle } from "./ProductRail";
export function SectionHeading({
  title,
  subtitle,
  href,
}: {
  title: string;
  subtitle: string;
  href?: string;
}) {
  return (
    <div className="mb-6 flex items-end justify-between gap-4">
      <div>
        <p className="mb-2 text-[10px] font-bold uppercase tracking-[.2em] text-[#ff3f6c]">
          {subtitle}
        </p>
        <h2 className="text-2xl font-extrabold tracking-tight text-[#282c3f] md:text-3xl">
          {title}
        </h2>
      </div>
      {href && (
        <Link
          href={href}
          className="flex shrink-0 items-center gap-2 text-xs font-bold text-[#ff3f6c]"
        >
          View all
          <ArrowRight size={15} />
        </Link>
      )}
    </div>
  );
}
const deptCols: Record<number, string> = {
  1: "",
  2: "sm:grid-cols-2",
  3: "sm:grid-cols-2 lg:grid-cols-3",
};
const fromPrice = (items: Product[]) =>
  money(Math.min(...items.map((p) => p.price)));

// Departments as large cards, then every product type as a photo pill. Only
// departments and types that have products are shown, and each tile gets a
// photo no other tile uses (alternate angles first), so the section does not
// repeat the product cards in the rails below.
export function CategoryShop({
  store,
  products,
}: {
  store: Storefront;
  products: Product[];
}) {
  const departments = store.categories
    .filter((c) => c.active !== false)
    .map((c) => {
      const items = products.filter((p) => p.category === c.slug);
      const types = c.subCategories
        .map((type) => ({
          type,
          items: items.filter((p) => p.subCategory === type),
        }))
        .filter((t) => t.items.length);
      return { category: c, items, types };
    })
    .filter((d) => d.items.length);
  if (!departments.length) return null;
  const used = new Set<string>();
  const photo = (preferred: string, items: Product[]) => {
    const options = [
      preferred,
      ...items.flatMap((p) => [altPhoto(p), ...p.gallery, p.image]),
    ];
    const src =
      options.find((s) => s && !used.has(s)) || options.find(Boolean)!;
    used.add(src);
    return src;
  };
  const tiles = departments.map((d) => ({
    ...d,
    image: photo(d.category.image, d.items),
  }));
  const types = departments.flatMap((d) =>
    d.types.map((t) => ({
      ...t,
      category: d.category,
      image: photo("", t.items),
    })),
  );
  return (
    <section aria-label="Shop by category" className="shell py-10 md:py-14">
      <SectionTitle
        eyebrow="Find your fit"
        title="Shop by category"
        href="/#catalog"
      />
      <div
        className={`grid gap-4 md:gap-5 ${deptCols[tiles.length] ?? "sm:grid-cols-2 lg:grid-cols-4"}`}
      >
        {tiles.map(({ category: c, items, types: kinds, image }) => (
          <Link
            key={c.id}
            href={`/?category=${c.slug}#catalog`}
            className="group relative isolate flex min-h-[280px] items-end overflow-hidden rounded-[28px] bg-[#f6efeb] p-5 sm:min-h-[360px] sm:p-6"
          >
            <Image
              src={image}
              alt=""
              fill
              sizes="(max-width:640px) 100vw, 50vw"
              className="-z-10 object-cover object-top transition duration-700 group-hover:scale-105"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 -z-10 bg-gradient-to-t from-[#2a1424]/85 via-[#2a1424]/20 to-transparent"
            />
            <div className="w-full text-white">
              <p className="text-[10px] font-bold uppercase tracking-[.22em] text-white/75">
                {items.length} {items.length === 1 ? "style" : "styles"} · from{" "}
                {fromPrice(items)}
              </p>
              <h3 className="font-display mt-1 text-3xl font-semibold md:text-4xl">
                {c.label}
              </h3>
              {kinds.length > 1 && (
                <p className="mt-1.5 text-xs text-white/80">
                  {kinds.map((k) => k.type).join(" · ")}
                </p>
              )}
              <span className="mt-4 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-bold text-[#3d1f35] transition group-hover:bg-[#ff3f6c] group-hover:text-white">
                Shop now
                <ArrowRight
                  size={14}
                  aria-hidden
                  className="transition group-hover:translate-x-0.5"
                />
              </span>
            </div>
          </Link>
        ))}
      </div>
      {types.length > 1 && (
        <ul className="-mx-1 mt-6 flex gap-3 overflow-x-auto px-1 pb-2 [scrollbar-width:none] md:flex-wrap">
          {types.map(({ category, type, items, image }) => (
            <li key={`${category.slug}-${type}`} className="shrink-0">
              <Link
                href={`/?category=${category.slug}&type=${encodeURIComponent(type)}#catalog`}
                className="flex items-center gap-3 rounded-full border border-[#f0e3e7] bg-white py-1.5 pl-1.5 pr-5 transition hover:-translate-y-0.5 hover:border-[#ff3f6c] hover:shadow-[0_12px_24px_-18px_#3d1f35]"
              >
                <Image
                  src={image}
                  alt=""
                  width={48}
                  height={48}
                  className="h-12 w-12 rounded-full object-cover object-top"
                />
                <span>
                  <span className="block text-[13px] font-bold text-[#3d1f35]">
                    {type}
                  </span>
                  <span className="block text-[11px] text-[#9a8592]">
                    {items.length} {items.length === 1 ? "style" : "styles"} ·
                    from {fromPrice(items)}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
export function DepartmentStrip({ store }: { store: Storefront }) {
  return (
    <nav
      aria-label="Shop departments"
      className="shell flex gap-5 overflow-x-auto py-5 md:justify-center md:gap-12 xl:hidden"
    >
      {store.categories.map((c) => (
        <Link
          href={`/?category=${c.slug}#catalog`}
          key={c.id}
          className="flex shrink-0 items-center gap-2 rounded-full border border-[#f3e4e8] bg-white py-1 pl-1 pr-4 text-xs font-semibold text-[#3d1f35] hover:border-[#ff3f6c] hover:text-[#ff3f6c]"
        >
          {c.image && (
            <Image
              src={c.image}
              alt=""
              width={36}
              height={36}
              className="h-9 w-9 rounded-full border border-[#eee8e6] object-cover object-top"
            />
          )}
          {c.label}
        </Link>
      ))}
    </nav>
  );
}
