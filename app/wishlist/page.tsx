import type { Metadata } from "next";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import Wishlist from "@/components/shop/Wishlist";
import RecentlyViewed from "@/components/shop/RecentlyViewed";

// Private, per-shopper page: never indexed.
export const metadata: Metadata = {
  title: "My wishlist",
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <div className="storefront min-h-screen bg-[#faf7f5]">
      <Header />
      <main className="shell min-h-[60vh] py-8 md:py-12">
        <Wishlist />
      </main>
      <RecentlyViewed />
      <Footer />
    </div>
  );
}
