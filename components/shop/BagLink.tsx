"use client";
import Link from "next/link";
import { Heart, Package, ShoppingBag, UserRound } from "lucide-react";
import { useShopping } from "./ShoppingProvider";
import { useWishlist } from "./WishlistProvider";

const badge =
  "absolute -right-2 -top-1.5 min-w-[17px] rounded-full bg-[#ff3f6c] px-1 text-center text-[10px] font-bold leading-[17px] text-white";
export default function BagLink() {
  const { items, customer } = useShopping();
  const { ids } = useWishlist();
  const bag = items.reduce((s, i) => s + i.quantity, 0);
  return (
    <div className="flex shrink-0 gap-4">
      <Link
        href="/account"
        className="flex flex-col items-center gap-1 text-[10px] font-semibold"
      >
        <UserRound size={20} />
        <span>{customer ? "Account" : "Login"}</span>
      </Link>
      {customer && (
        <Link
          href="/orders"
          className="hidden flex-col items-center gap-1 text-[10px] font-semibold sm:flex"
        >
          <Package size={20} />
          <span>Orders</span>
        </Link>
      )}
      <Link
        href="/wishlist"
        aria-label={`Wishlist, ${ids.length} items`}
        className="flex flex-col items-center gap-1 text-[10px] font-semibold"
      >
        <span className="relative">
          <Heart size={20} aria-hidden />
          {ids.length > 0 && <span className={badge}>{ids.length}</span>}
        </span>
        <span aria-hidden>Wishlist</span>
      </Link>
      <Link
        href="/cart"
        aria-label={`Bag, ${bag} items`}
        className="flex flex-col items-center gap-1 text-[10px] font-semibold"
      >
        <span className="relative">
          <ShoppingBag size={20} data-bag-target aria-hidden />
          {bag > 0 && <span className={badge}>{bag}</span>}
        </span>
        <span aria-hidden>Bag</span>
      </Link>
    </div>
  );
}
