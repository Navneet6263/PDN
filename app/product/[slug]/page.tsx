import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Check,
  ChevronRight,
  PackageCheck,
  Star,
} from "lucide-react";
import { getProduct, getStorefront, getProducts, siteUrl } from "@/lib/api";
import { money } from "@/lib/types";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import ProductGallery from "@/components/ProductGallery";
import RecentlyViewed from "@/components/shop/RecentlyViewed";
import ProductCard from "@/components/ProductCard";
import ProductPurchase from "@/components/shop/ProductPurchase";
import ProductReviews from "@/components/shop/ProductReviews";
type Props = { params: Promise<{ slug: string }> };
export const dynamic = "force-dynamic";
const openByDefault = ["Exchange rules", "Return & refund rules"];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const p = await getProduct(slug);
  if (!p) return { title: "Product not found" };
  const { settings } = await getStorefront();
  return {
    title: { absolute: p.seoTitle || `${p.name} | ${settings.storeName}` },
    description: p.seoDescription || p.description.slice(0, 160),
    alternates: { canonical: `/product/${p.slug}` },
    openGraph: {
      siteName: settings.storeName,
      title: p.name,
      description: p.description.slice(0, 160),
      images: [p.image, ...p.gallery.filter((src) => src !== p.image)].slice(
        0,
        4,
      ),
    },
    twitter: { card: "summary_large_image" },
  };
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const p = await getProduct(slug);
  if (!p) notFound();
  const [{ settings, categories }, all] = await Promise.all([
    getStorefront(),
    getProducts(),
  ]);
  const department =
    categories.find((c) => c.slug === p.category)?.label || p.category;
  // Same category first, then other styles, so the row is never half empty.
  const others = all.filter((item) => item.id !== p.id && item.stock > 0);
  const related = [
    ...others.filter((item) => item.category === p.category),
    ...others.filter((item) => item.category !== p.category),
  ].slice(0, 4);
  const discount =
    p.originalPrice > p.price
      ? Math.round((1 - p.price / p.originalPrice) * 100)
      : 0;
  const specs = [
    ["Brand", p.brand],
    ["Category", department],
    ["Type", p.subCategory],
    ["Fabric", p.material],
    ["Colours", p.colors.join(", ")],
    ["Sizes", p.sizes.join(", ")],
  ].filter(([, v]) => v);
  const policies = [
    ["Care instructions", p.care],
    ["Exchange rules", p.exchangePolicy || settings.exchangePolicy],
    ["Return & refund rules", p.returnPolicy || settings.returnPolicy],
    ["Shipping & delivery", p.shippingInfo || settings.shippingInfo],
    ["Warranty / guarantee", p.warrantyInfo || settings.warrantyInfo],
    ["Additional information", p.additionalInfo],
  ].filter(([, v]) => v);
  const productUrl = `${siteUrl}/product/${p.slug}`;
  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      ["Home", siteUrl],
      [department, `${siteUrl}/?category=${p.category}`],
      [p.name, productUrl],
    ].map(([name, item], i) => ({
      "@type": "ListItem",
      position: i + 1,
      name,
      item,
    })),
  };
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    description: p.description,
    image: p.gallery.map((src) => new URL(src, siteUrl).href),
    sku: p.id,
    brand: { "@type": "Brand", name: p.brand },
    offers: {
      "@type": "Offer",
      url: productUrl,
      priceCurrency: "INR",
      price: p.price,
      availability: `https://schema.org/${p.stock ? "InStock" : "OutOfStock"}`,
      itemCondition: "https://schema.org/NewCondition",
    },
    // Only from real reviews; never shown without them.
    ...(p.reviewCount && p.ratingAverage
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: p.ratingAverage.toFixed(1),
            reviewCount: p.reviewCount,
          },
        }
      : {}),
  };
  return (
    <div className="storefront">
      <Header />
      <main className="shell pb-24 pt-6 md:py-10 lg:pb-12">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify([jsonLd, breadcrumbLd]).replace(
              /</g,
              "\\u003c",
            ),
          }}
        />
        <nav aria-label="Breadcrumb" className="mb-6 md:mb-8">
          <ol className="flex flex-wrap items-center gap-1.5 text-xs text-[#7b8190]">
            <li>
              <Link href="/" className="hover:text-[#ff3f6c]">
                Home
              </Link>
            </li>
            <li aria-hidden>
              <ChevronRight size={12} />
            </li>
            <li>
              <Link
                href={`/?category=${p.category}#catalog`}
                className="hover:text-[#ff3f6c]"
              >
                {department}
              </Link>
            </li>
            <li aria-hidden>
              <ChevronRight size={12} />
            </li>
            <li aria-current="page" className="truncate text-[#282c3f]">
              {p.name}
            </li>
          </ol>
        </nav>

        <div className="grid items-start gap-8 md:grid-cols-2 lg:gap-14">
          <div className="md:sticky md:top-28">
            <ProductGallery
              images={[p.image, ...p.gallery.filter((src) => src !== p.image)]}
              name={p.name}
            />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[.16em] text-[#e0315c]">
              {p.brand} · {p.subCategory}
            </p>
            <h1 className="font-display mt-2 text-3xl font-semibold leading-tight text-[#3d1f35] lg:text-[40px]">
              {p.name}
            </h1>
            {!!p.reviewCount && (
              <a
                href="#reviews"
                className="mt-3 inline-flex items-center gap-2 rounded-full border border-[#eceef2] px-3 py-1 text-xs transition hover:border-[#282c3f]"
              >
                <span className="flex items-center gap-1 font-bold">
                  {p.ratingAverage?.toFixed(1)}
                  <Star
                    size={12}
                    aria-hidden
                    className="fill-[#14958f] text-[#14958f]"
                  />
                </span>
                <span className="text-[#7b8190]">{p.reviewCount} ratings</span>
              </a>
            )}

            <div className="mt-5 border-y border-[#eef0f3] py-4">
              <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="text-2xl font-bold tracking-tight text-[#282c3f]">
                  {money(p.price)}
                </span>
                {discount > 0 && (
                  <>
                    <s className="text-sm text-[#7b8190]">
                      MRP {money(p.originalPrice)}
                    </s>
                    <span className="text-sm font-bold text-[#ff905a]">
                      ({discount}% OFF)
                    </span>
                  </>
                )}
              </p>
              <p className="mt-1 text-[11px] font-semibold text-[#03a685]">
                Inclusive of all taxes
              </p>
              <p
                className={`mt-3 flex items-center gap-2 text-xs font-semibold ${p.stock ? "text-[#03a685]" : "text-red-700"}`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${p.stock ? "bg-[#03a685]" : "bg-red-700"}`}
                />
                {p.stock === 0
                  ? "Currently out of stock"
                  : p.stock <= 5
                    ? `Hurry, only ${p.stock} left`
                    : "In stock, ready to ship"}
              </p>
            </div>

            <ProductPurchase product={p} />

            <section aria-labelledby="specs" className="mt-8">
              <h2
                id="specs"
                className="text-sm font-bold uppercase tracking-wider text-[#282c3f]"
              >
                Product details
              </h2>
              <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4 border-b border-[#eef0f3] pb-6 text-sm">
                {specs.map(([label, value]) => (
                  <div key={label} className="min-w-0">
                    <dt className="text-[11px] text-[#7b8190]">{label}</dt>
                    <dd className="mt-0.5 font-medium text-[#282c3f]">
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="mt-5 whitespace-pre-line text-sm leading-7 text-[#5f6675]">
                {p.description}
              </p>
            </section>

            {p.packageContents.length > 0 && (
              <section className="mt-8 rounded-2xl bg-[#f8f6f3] p-5 sm:p-6">
                <h2 className="flex items-center gap-2 text-sm font-bold">
                  <PackageCheck
                    size={18}
                    aria-hidden
                    className="text-[#b9915a]"
                  />
                  What’s in the package
                </h2>
                <ul className="mt-4 space-y-2.5">
                  {p.packageContents.map((item, i) => (
                    <li
                      key={i}
                      className="flex items-start justify-between gap-4 text-sm"
                    >
                      <span className="flex items-start gap-2.5">
                        <Check
                          size={15}
                          aria-hidden
                          className="mt-0.5 shrink-0 text-[#03a685]"
                        />
                        {item.name}
                      </span>
                      <span className="shrink-0 tabular-nums text-[#7b8190]">
                        × {item.quantity}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="mt-4 border-t border-[#ebe5df] pt-3 text-[11px] leading-5 text-[#7b8190]">
                  Package includes only the items listed above. Styling props
                  shown in photos are not included unless listed.
                </p>
              </section>
            )}

            <div className="mt-8 divide-y divide-[#eef0f3] border-y border-[#eef0f3]">
              {policies.map(([title, value]) => (
                <details
                  key={title}
                  className="group"
                  open={openByDefault.includes(title)}
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between py-4 text-sm font-semibold text-[#282c3f] [&::-webkit-details-marker]:hidden">
                    {title}
                    <ChevronRight
                      size={16}
                      aria-hidden
                      className="text-[#7b8190] transition-transform group-open:rotate-90"
                    />
                  </summary>
                  <p className="pb-4 whitespace-pre-line text-sm leading-6 text-[#5f6675]">
                    {value}
                  </p>
                </details>
              ))}
            </div>
            <Link href="/#catalog" className="btn-outline mt-8 rounded-lg">
              <ArrowLeft size={15} aria-hidden /> Continue exploring
            </Link>
          </div>
        </div>

        <ProductReviews productId={p.id} />
        {related.length > 0 && (
          <section aria-labelledby="related" className="py-14">
            <p className="text-[10px] font-bold uppercase tracking-[.24em] text-[#e0315c]">
              Complete the edit
            </p>
            <h2
              id="related"
              className="font-display mb-6 mt-2 text-3xl font-semibold text-[#3d1f35]"
            >
              You might also love
            </h2>
            <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
              {related.map((item) => (
                <ProductCard key={item.id} product={item} />
              ))}
            </div>
          </section>
        )}
      </main>
      <RecentlyViewed exclude={p.id} />
      <Footer />
    </div>
  );
}
