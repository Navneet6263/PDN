"use client";
import { useState } from "react";
import { Heart } from "lucide-react";
import { useWishlist } from "./WishlistProvider";

// Heart toggle. `icon` sits on a product photo; `full` is the labelled
// button beside "Add to bag" on the product page.
export default function WishlistButton({
  productId,
  name,
  variant = "icon",
  className = "",
}: {
  productId: string;
  name: string;
  variant?: "icon" | "full";
  className?: string;
}) {
  const { has, toggle, ready } = useWishlist();
  const [error, setError] = useState("");
  const saved = has(productId);
  async function press() {
    setError("");
    try {
      await toggle(productId);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const heart = (
    <Heart
      size={variant === "icon" ? 17 : 16}
      aria-hidden
      className={`transition-transform ${saved ? "scale-110 fill-[#ff3f6c] text-[#ff3f6c]" : ""}`}
    />
  );
  if (variant === "icon")
    return (
      <button
        type="button"
        disabled={!ready}
        aria-pressed={saved}
        aria-label={
          saved ? `Remove ${name} from wishlist` : `Save ${name} to wishlist`
        }
        title={error || (saved ? "Wishlisted" : "Wishlist")}
        onClick={() => void press()}
        className={`glass-light flex h-9 w-9 items-center justify-center rounded-full text-[#3d1f35] shadow-sm transition hover:scale-105 active:scale-90 disabled:opacity-60 ${className}`}
      >
        {heart}
      </button>
    );
  return (
    <>
      <button
        type="button"
        disabled={!ready}
        aria-pressed={saved}
        onClick={() => void press()}
        className={`flex items-center justify-center gap-2 rounded-lg border px-5 py-4 text-sm font-bold transition active:scale-[.98] disabled:opacity-60 ${saved ? "border-[#ff3f6c] text-[#c62f57]" : "border-[#d4d5d9] text-[#282c3f] hover:border-[#282c3f]"} ${className}`}
      >
        {heart}
        {saved ? "Wishlisted" : "Wishlist"}
      </button>
      {error && (
        <p role="alert" className="text-xs text-red-700">
          {error}
        </p>
      )}
    </>
  );
}
