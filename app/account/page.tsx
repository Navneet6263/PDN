import type { Metadata } from "next";
import Header from "@/components/Header";
import Account from "@/components/shop/Account";
import Footer from "@/components/Footer";

// Private page: never indexed. /account?mode=signup opens the sign-up form;
// ?next=/checkout returns there after signing in (only same-site paths).
export const metadata: Metadata = {
  title: "Login or sign up",
  robots: { index: false, follow: false },
};
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string; next?: string }>;
}) {
  const { mode, next } = await searchParams;
  const safeNext = next && /^\/(?![/\\])/.test(next) ? next : undefined;
  return (
    <div className="storefront min-h-screen bg-[#faf7f5]">
      <Header />
      <main className="shell py-8 md:py-16">
        <Account signup={mode === "signup"} next={safeNext} />
      </main>
      <Footer />
    </div>
  );
}
