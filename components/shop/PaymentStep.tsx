"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Banknote,
  Building2,
  CreditCard,
  Loader2,
  Lock,
  ShieldCheck,
  Smartphone,
  Wallet,
} from "lucide-react";
import { request } from "@/lib/shopping";
import { money } from "@/lib/types";
import {
  codAllowed,
  orderTotals,
  withCoupon,
  type CouponRule,
  type Order,
  type PaymentCheckout,
  type PaymentMethod,
} from "@/lib/orders";
import { useShopping } from "./ShoppingProvider";
import { usePayment } from "./Payment";
import { bagTotals, useCheckout } from "./useCheckout";
import PriceBreakup from "./PriceBreakup";
import BagLines from "./BagLines";
import SignInPrompt from "./SignInPrompt";
import { CouponBox, MethodCard } from "./PaymentOptions";

const onlineMethods = [
  [Smartphone, "UPI"],
  [CreditCard, "Cards"],
  [Building2, "Net banking"],
  [Wallet, "Wallets"],
] as const;

export default function PaymentStep() {
  const { customer, ready, refresh, error: bagError } = useShopping();
  const router = useRouter();
  const { pay, dialog } = usePayment();
  const [placing, setPlacing] = useState<"" | "order" | "gateway">("");
  const { data, error: loadError } = useCheckout(placing !== "");
  const [error, setError] = useState("");
  const [method, setMethod] = useState<PaymentMethod | null>(null);
  const [coupon, setCoupon] = useState<CouponRule | null>(null);
  // One key per attempt: a retry or double tap returns the same order.
  const attempt = useRef("");

  const totals = useMemo(() => {
    if (!data) return null;
    const { charges } = data.options;
    const preview = withCoupon(
      orderTotals(data.subtotal, charges, method || "online"),
      coupon,
    );
    const codTotal = withCoupon(
      orderTotals(data.subtotal, charges, "cod"),
      coupon,
    ).total;
    return {
      ...bagTotals(data),
      preview,
      codOk: codAllowed(charges, codTotal),
    };
  }, [data, method, coupon]);

  useEffect(() => {
    if (!data || !totals) return;
    if (method === "cod" && !totals.codOk)
      setMethod(data.options.online ? "online" : null);
    if (!method)
      setMethod(data.options.online ? "online" : totals.codOk ? "cod" : null);
  }, [data, totals]);
  useEffect(() => {
    if (data && !data.address) router.replace("/checkout");
  }, [data]);

  const status = (text: string) => (
    <p role="status" className="py-10 text-center text-sm">
      {text}
    </p>
  );
  if (!ready) return status(bagError || "Loading...");
  if (!customer) return <SignInPrompt />;
  if (loadError) return <p role="alert">{loadError}</p>;
  if (!data || !totals || !data.address)
    return status("Preparing secure payment...");
  if (!data.valid)
    return (
      <div className="mx-auto max-w-md rounded-2xl bg-[#f5f5f6] p-8 text-center">
        <p className="font-bold">
          Your bag is empty or has items that are no longer available.
        </p>
        <Link href="/cart" className="btn-primary mt-5">
          Review bag
        </Link>
      </div>
    );
  const address = data.address;
  const { online, charges } = data.options;
  const total = totals.preview.total;
  const nothingAvailable = !online && !totals.codOk;
  const isPayU = online?.provider === "payu";

  // A changed coupon changes the total, so the next attempt gets a new key.
  const applyCoupon = (code: string) =>
    request<CouponRule>("/customer/coupon", { code }).then(
      (rule) => {
        setCoupon(rule);
        attempt.current = "";
      },
      (e) => {
        setCoupon(null);
        throw e;
      },
    );

  async function payNow() {
    if (!method || placing) return;
    setPlacing("order");
    setError("");
    attempt.current ||= crypto.randomUUID();
    try {
      const result = await request<{
        order: Order;
        checkout: PaymentCheckout;
        paymentError: string;
      }>("/customer/orders", {
        address,
        paymentMethod: method,
        idempotencyKey: attempt.current,
        couponCode: coupon?.code || "",
      });
      attempt.current = "";
      const { order } = result;
      let problem = result.paymentError;
      if (order.status === "pending_payment" && result.checkout) {
        setPlacing("gateway");
        // Redirect gateways (PayU) leave the page here; popup gateways return.
        await pay(order.number, result.checkout, order.total).catch((e) => {
          problem = (e as Error).message;
        });
      }
      await refresh();
      // The order exists either way; its page offers retry or pay on delivery.
      router.push(
        `/orders/${order.number}?placed=1${problem ? `&error=${encodeURIComponent(problem.slice(0, 200))}` : ""}`,
      );
    } catch (e) {
      setError((e as Error).message);
      setPlacing("");
    }
  }

  const payLabel = method === "cod" ? "Place order" : `Pay ${money(total)}`;
  const payButton = (cls: string) => (
    <button
      type="button"
      onClick={() => void payNow()}
      disabled={!method || !!placing || nothingAvailable}
      aria-busy={!!placing}
      className={`flex items-center justify-center gap-2 rounded-md bg-[#ff3f6c] font-bold uppercase tracking-wide text-white transition hover:bg-[#e93761] active:scale-[0.98] disabled:opacity-50 ${cls}`}
    >
      {placing ? (
        <Loader2 size={16} aria-hidden className="animate-spin" />
      ) : (
        <Lock size={14} aria-hidden />
      )}
      {placing ? "Please wait" : payLabel}
    </button>
  );

  return (
    <>
      {dialog}
      {placing && (
        <div
          role="status"
          aria-live="assertive"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-white/95 px-8 text-center"
        >
          <Loader2
            size={40}
            aria-hidden
            className="animate-spin text-[#ff3f6c]"
          />
          <p className="text-lg font-bold">
            {placing === "order"
              ? "Placing your order..."
              : isPayU
                ? "Taking you to PayU's secure payment page..."
                : "Opening secure payment..."}
          </p>
          <p className="max-w-xs text-sm text-gray-500">
            Please don't press back or close this page.
          </p>
        </div>
      )}

      {/* Sticky pay bar: who it's going to, the total, and Pay now — always in reach. */}
      <div className="sticky top-14 z-20 -mx-4 mb-5 border-b border-[#eaeaec] bg-white/95 px-4 py-3 backdrop-blur sm:top-[72px] sm:-mx-8 sm:px-8">
        <div className="mx-auto flex max-w-[1200px] items-center gap-4">
          <div className="min-w-0 flex-1 text-xs sm:text-sm">
            <p className="truncate">
              Deliver to <strong>{address.name}</strong>, {address.pin}
            </p>
            <p className="truncate text-gray-500">
              {address.line}, {address.city}{" "}
              <Link
                href="/checkout"
                className="ml-1 font-bold text-[#ff3f6c] hover:underline"
              >
                Change
              </Link>
            </p>
          </div>
          <div className="hidden text-right sm:block">
            <p className="text-lg font-bold leading-tight tabular-nums">
              {money(total)}
            </p>
            <p className="text-[11px] text-gray-500">Total payable</p>
          </div>
          {payButton("hidden px-8 py-3.5 text-sm sm:flex")}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          <p className="font-bold">We couldn't place your order</p>
          <p className="mt-1">{error}</p>
          {/bag|sold out|available/i.test(error) && (
            <Link
              href="/cart"
              className="mt-2 inline-block font-bold underline"
            >
              Review bag
            </Link>
          )}
        </div>
      )}

      <div className="grid items-start gap-6 pb-28 lg:grid-cols-[1fr_360px] lg:pb-0">
        <section aria-labelledby="pay-mode" className="space-y-4">
          <h1 id="pay-mode" className="text-lg font-bold">
            Choose payment mode
          </h1>
          <fieldset disabled={!!placing} className="space-y-3">
            <legend className="sr-only">Payment mode</legend>
            {online && (
              <MethodCard
                selected={method === "online"}
                onSelect={() => setMethod("online")}
                title={
                  <>
                    Pay online
                    <span className="rounded bg-[#e6f8f3] px-2 py-0.5 text-[10px] font-bold text-[#03a685]">
                      RECOMMENDED
                    </span>
                  </>
                }
                detail={
                  isPayU
                    ? "Pick UPI, card, net banking or wallet on PayU's secure page."
                    : online.label
                }
              >
                <span className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {onlineMethods.map(([Icon, label]) => (
                    <span
                      key={label}
                      className="flex items-center gap-2 rounded-lg border border-[#eaeaec] bg-[#fafafa] px-3 py-2 text-xs font-semibold"
                    >
                      <Icon size={16} aria-hidden className="text-[#535766]" />
                      {label}
                    </span>
                  ))}
                </span>
              </MethodCard>
            )}
            <MethodCard
              selected={method === "cod"}
              disabled={!totals.codOk}
              onSelect={() => setMethod("cod")}
              title={
                <>
                  <span className="flex-1">Cash on delivery</span>
                  <Banknote size={22} aria-hidden className="text-gray-400" />
                </>
              }
              detail={
                !charges.codEnabled
                  ? "Not available right now."
                  : !totals.codOk
                    ? `Available for orders up to ${money(charges.codMaxOrder)}.`
                    : charges.codFee
                      ? `Pay by cash or UPI at your door · ${money(charges.codFee)} handling fee`
                      : "Pay by cash or UPI at your door"
              }
            />
            {nothingAvailable && (
              <p role="alert" className="text-sm text-red-700">
                No payment mode is available for this order right now. Please
                contact the store.
              </p>
            )}
          </fieldset>
          <p className="flex items-start gap-2 rounded-xl bg-[#f5f5f6] p-4 text-xs leading-5 text-[#535766]">
            <ShieldCheck
              size={18}
              aria-hidden
              className="shrink-0 text-[#20bd99]"
            />
            {isPayU
              ? "Online payments are processed by PayU over an encrypted connection. Your card details and UPI PIN are entered on PayU's page and never reach our store."
              : "Your order is reserved for you as soon as it is placed."}
          </p>
        </section>

        <aside
          aria-label="Order summary"
          className="space-y-5 rounded-2xl border border-[#eaeaec] bg-white p-4 sm:p-6 lg:sticky lg:top-44"
        >
          <CouponBox
            coupon={coupon}
            subtotal={data.subtotal}
            disabled={!!placing}
            onApply={applyCoupon}
            onRemove={() => {
              setCoupon(null);
              attempt.current = "";
            }}
          />
          <BagLines lines={data.lines} />
          <PriceBreakup
            discount={totals.preview.discount}
            couponCode={coupon?.code}
            mrp={totals.mrp}
            items={totals.units}
            subtotal={totals.preview.subtotal}
            shippingFee={totals.preview.shippingFee}
            codFee={totals.preview.codFee}
            total={total}
          />
          {payButton("hidden w-full p-4 text-sm lg:flex")}
        </aside>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-4 border-t bg-white px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_#0000000f] sm:hidden">
        <div className="min-w-0 flex-1">
          <p className="text-lg font-bold leading-tight tabular-nums">
            {money(total)}
          </p>
          <p className="text-[11px] text-gray-500">
            {method === "cod" ? "Pay at delivery" : "Total payable"}
          </p>
        </div>
        {payButton("px-6 py-3.5 text-sm")}
      </div>
    </>
  );
}
