-- Saved products per customer, and coupons shown in "Available offers".
-- Both columns have defaults, so existing rows need no backfill.
ALTER TABLE "Customer" ADD COLUMN "wishlist" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "Coupon" ADD COLUMN "listed" BOOLEAN NOT NULL DEFAULT false;
