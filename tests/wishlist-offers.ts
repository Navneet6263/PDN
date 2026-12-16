import assert from "node:assert/strict";
import seed from "./fixtures/demo-products.json";
import type { Offer } from "../lib/orders";
type Api = (
  path: string,
  method?: string,
  body?: unknown,
  session?: string,
) => Promise<Response>;

// Only listed, live, open-to-all coupons are advertised; test and staff codes
// never appear. Wishlists merge, de-duplicate and drop unknown products.
export async function checkWishlistAndOffers(api: Api) {
  const coupon = (code: string, extra: object) =>
    api("/admin/coupons", "POST", {
      code,
      type: "percent",
      value: 10,
      active: true,
      ...extra,
    });
  const past = new Date(Date.now() - 86400000).toISOString();
  for (const [code, extra] of [
    ["SHOWME10", { listed: true, minOrder: 999, description: "10% off" }],
    ["HIDDEN10", {}],
    ["TESTONE", { listed: true, type: "fixed_total", value: 1 }],
    ["VIPLIST", { listed: true, allowedEmails: ["vip@test.local"] }],
    ["PAUSED10", { listed: true, active: false }],
    ["OVER10", { listed: true, endsAt: past, startsAt: null }],
  ] as const)
    assert.equal((await coupon(code, extra)).status, 201, code);
  const offers: Offer[] = await (
    await api("/offers", "GET", undefined, "")
  ).json();
  assert.deepEqual(
    offers.map((o) => o.code),
    ["SHOWME10"],
  );
  assert.equal(offers[0].minOrder, 999);
  assert.equal("allowedEmails" in offers[0], false);

  const make = async (slug: string) =>
    (
      await (
        await api("/admin/products", "POST", {
          ...seed[0],
          slug,
          published: true,
          openingStock: { "Free Size|Maroon": 5 },
        })
      ).json()
    ).id as string;
  const first = await make("wishlist-test-one");
  const second = await make("wishlist-test-two");
  const ids: string[] = await (
    await api(`/products?ids=${second},missing,${first}`, "GET", undefined, "")
  )
    .json()
    .then((rows: { id: string }[]) => rows.map((r) => r.id));
  assert.deepEqual(ids.sort(), [first, second].sort());

  assert.equal(
    (await api("/customer/wishlist", "GET", undefined, "")).status,
    401,
  );
  const account = await api(
    "/customer/register",
    "POST",
    {
      name: "Wishlist Tester",
      email: "wishlist@test.local",
      password: "wishlist-test-password",
    },
    "",
  );
  const shopper = account.headers.get("set-cookie")!.split(";")[0];
  const wish = (method: string, path = "", body?: unknown) =>
    api(`/customer/wishlist${path}`, method, body, shopper).then((r) =>
      r.json(),
    );
  assert.deepEqual(await wish("GET"), []);
  // A guest merge keeps order, removes duplicates and unknown products.
  assert.deepEqual(await wish("POST", "", { ids: [first, "nope", first] }), [
    first,
  ]);
  assert.deepEqual(await wish("POST", "", { ids: [second] }), [second, first]);
  assert.deepEqual(await wish("DELETE", `/${second}`), [first]);
  assert.deepEqual(await wish("GET"), [first]);
  assert.equal(
    (await api("/customer/wishlist", "POST", { ids: [] }, shopper)).status,
    400,
  );
}
