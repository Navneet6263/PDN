"use client";
import { useState, type ComponentProps } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  Eye,
  EyeOff,
  Heart,
  LogOut,
  MapPin,
  Package,
  ShoppingBag,
} from "lucide-react";
import { useShopping } from "./ShoppingProvider";
import { request } from "@/lib/shopping";

const copy = {
  login: {
    title: "Login",
    lead: "Get access to your orders, saved bag and delivery addresses.",
    button: "Login",
    switchText: "New here? Create an account",
  },
  register: {
    title: "Looks like you're new here!",
    lead: "Sign up with your email to get started and keep your bag on every device.",
    button: "Create account",
    switchText: "Existing user? Log in",
  },
};
const perks = [
  "Bag and wishlist saved across devices",
  "Track every order live",
  "Faster checkout with saved address",
];

// Underlined input with its label above, as on most Indian shopping sites.
function Field({
  label,
  ...input
}: { label: string } & ComponentProps<"input">) {
  return (
    <label className="block">
      <span className="text-xs font-semibold text-[#7b8190]">{label}</span>
      <input
        {...input}
        className={`mt-1 w-full border-0 border-b-2 border-[#e4e6eb] bg-transparent px-0 py-2.5 text-base text-[#282c3f] outline-none transition-colors placeholder:text-[#b5bac4] focus:border-[#ff3f6c] focus-visible:outline-none ${input.className ?? ""}`}
      />
    </label>
  );
}

// `next` is a same-site path to open after signing in (Buy now → /checkout).
export default function Account({
  signup = false,
  next,
}: {
  signup?: boolean;
  next?: string;
}) {
  const { customer, refresh, logout, error: bagError } = useShopping();
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [register, setRegister] = useState(signup);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const mode = register ? copy.register : copy.login;

  if (customer)
    return (
      <div className="mx-auto max-w-3xl">
        <div className="flex items-center gap-4 rounded-3xl bg-workari p-6 text-white sm:p-8">
          <span className="font-display flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white/15 text-2xl font-semibold uppercase">
            {customer.name.trim().charAt(0)}
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-bold">Hi, {customer.name}</h1>
            <p className="truncate text-sm text-white/75">{customer.email}</p>
          </div>
        </div>
        {bagError && (
          <p
            role="alert"
            className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-700"
          >
            {bagError}
            <button
              onClick={() => void refresh()}
              className="ml-2 font-bold underline"
            >
              Retry bag sync
            </button>
          </p>
        )}
        <nav
          aria-label="My account"
          className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4"
        >
          {(
            [
              ["/orders", Package, "My orders", "Track, cancel or pay"],
              ["/wishlist", Heart, "Wishlist", "Styles you saved"],
              ["/cart", ShoppingBag, "My bag", "Saved on every device"],
              ["/checkout", MapPin, "Checkout", "Saved delivery address"],
            ] as const
          ).map(([href, Icon, title, text]) => (
            <Link
              key={href}
              href={href}
              className="group rounded-2xl border border-[#eceef2] bg-white p-5 transition hover:-translate-y-0.5 hover:border-[#ff3f6c] hover:shadow-[0_16px_30px_-24px_#3d1f35]"
            >
              <Icon size={20} aria-hidden className="text-[#ff3f6c]" />
              <p className="mt-3 font-bold text-[#282c3f]">{title}</p>
              <p className="mt-0.5 text-xs text-[#7b8190]">{text}</p>
            </Link>
          ))}
        </nav>
        <button
          onClick={() => logout().catch((e) => setError(e.message))}
          className="mt-6 inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-[#535766] transition hover:bg-[#f5f6f8]"
        >
          <LogOut size={16} aria-hidden /> Sign out
        </button>
        {error && (
          <p role="alert" className="mt-2 text-sm text-red-700">
            {error}
          </p>
        )}
      </div>
    );

  return (
    <div className="mx-auto grid max-w-[820px] overflow-hidden rounded-[28px] bg-white shadow-[0_30px_70px_-40px_rgba(61,31,53,0.55)] ring-1 ring-[#f0e6ea] md:grid-cols-[0.85fr_1fr]">
      <div className="relative overflow-hidden bg-workari px-6 py-7 text-white md:px-9 md:py-11">
        <div
          aria-hidden
          className="absolute -bottom-24 -right-16 h-64 w-64 rounded-full bg-[#ff3f6c]/30 blur-3xl"
        />
        <h1 className="relative text-2xl font-bold leading-tight md:text-[28px]">
          {mode.title}
        </h1>
        <p className="relative mt-3 text-sm leading-6 text-white/80">
          {mode.lead}
        </p>
        <ul className="relative mt-8 hidden space-y-3 text-sm md:block">
          {perks.map((perk) => (
            <li key={perk} className="flex items-center gap-3">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/15">
                <Check size={13} aria-hidden />
              </span>
              {perk}
            </li>
          ))}
        </ul>
      </div>

      <form
        className="flex flex-col px-6 py-7 md:px-10 md:py-11"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          const form = new FormData(e.currentTarget);
          try {
            await request(
              `/customer/${register ? "register" : "login"}`,
              Object.fromEntries(form),
            );
            await refresh();
            if (next) router.replace(next);
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="space-y-6">
          {register && (
            <Field
              label="Full name"
              name="name"
              required
              minLength={2}
              maxLength={100}
              autoComplete="name"
              placeholder="As you'd like us to address you"
            />
          )}
          <Field
            label="Email address"
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="you@example.com"
          />
          <div className="relative">
            <Field
              label={register ? "Create a password" : "Password"}
              name="password"
              type={showPassword ? "text" : "password"}
              required
              minLength={8}
              maxLength={128}
              autoComplete={register ? "new-password" : "current-password"}
              placeholder={register ? "At least 8 characters" : ""}
              className="pr-11"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute bottom-1.5 right-0 rounded-lg p-2 text-[#7b8190] transition hover:bg-[#f5f6f8]"
            >
              {showPassword ? (
                <EyeOff size={17} aria-hidden />
              ) : (
                <Eye size={17} aria-hidden />
              )}
            </button>
          </div>
        </div>

        <p className="mt-6 text-[11px] leading-5 text-[#7b8190]">
          By continuing, you agree to our{" "}
          <Link
            href="/policies/terms-and-conditions"
            className="font-semibold text-[#ff3f6c] hover:underline"
          >
            Terms of Use
          </Link>{" "}
          and{" "}
          <Link
            href="/policies/privacy-policy"
            className="font-semibold text-[#ff3f6c] hover:underline"
          >
            Privacy Policy
          </Link>
          . Items already in your bag stay there.
        </p>
        {(error || bagError) && (
          <p
            role="alert"
            className="mt-4 rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700"
          >
            {error || bagError}
          </p>
        )}
        <button
          disabled={busy}
          className="mt-5 w-full rounded-lg bg-[#ff3f6c] py-3.5 text-sm font-bold uppercase tracking-wide text-white shadow-[0_12px_24px_-14px_#ff3f6c] transition hover:bg-[#e93761] active:scale-[0.99] disabled:opacity-50"
        >
          {busy ? "Please wait…" : mode.button}
        </button>
        <button
          type="button"
          onClick={() => {
            setRegister(!register);
            setError("");
          }}
          className="mt-auto pt-8 text-center text-sm font-bold text-[#3d1f35] transition hover:text-[#ff3f6c]"
        >
          {mode.switchText}
        </button>
      </form>
    </div>
  );
}
