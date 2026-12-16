import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Product } from "../lib/types";
import seed from "./fixtures/demo-products.json";

type Api = (
  path: string,
  method?: string,
  body?: unknown,
  session?: string,
) => Promise<Response>;
type Row = {
  id: string;
  sku: string;
  size: string;
  onHand: number;
  reserved: number;
  available: number;
  active: boolean;
  totals: Record<string, number>;
  product: { id: string };
};

export async function checkInventory(api: Api) {
  await api("/admin/categories", "POST", {
    slug: "inventory-test",
    label: "Inventory test",
    image: "",
    subCategories: [],
    position: 300,
    active: true,
    code: "kur",
  });
  const draft = {
    ...seed[0],
    slug: "inventory-test-kurta",
    category: "inventory-test",
    published: true,
    sizes: ["S", "M"],
    colors: ["Blue"],
    openingStock: { "S|Blue": 2 },
  };
  const created = await api("/admin/products", "POST", draft);
  assert.equal(created.status, 201);
  let product = (await created.json()) as Product;
  const n = String(product.number).padStart(4, "0");
  const sku = (size: string) => product.variants!.find((v) => v.size === size)!;
  assert.equal(sku("S").sku, `WRK-KUR-${n}-S`);
  assert.equal(sku("S").available, 2);
  assert.equal(sku("M").available, 0);
  assert.equal(product.stock, 2);

  // Removing a size retires its SKU; opening stock never repeats.
  product = await (
    await api(`/admin/products/${product.id}`, "PUT", {
      ...draft,
      sizes: ["S", "L"],
      openingStock: { "S|Blue": 50, "L|Blue": 1 },
    })
  ).json();
  assert.equal(sku("S").onHand, 2);
  assert.equal(sku("L").onHand, 1);
  assert.equal(sku("M").active, false);
  const shop = await (await api(`/products/${product.slug}`)).json();
  assert.deepEqual(shop.variants.map((v: { size: string }) => v.size).sort(), [
    "L",
    "S",
  ]);
  assert.equal(shop.variants[0].onHand, undefined);
  const S = sku("S").id,
    L = sku("L").id;

  // Vendors.
  assert.equal(
    (
      await api("/admin/vendors", "POST", {
        name: "Jaipur Prints",
        mobile: "9876543210",
        gstNumber: "BAD",
      })
    ).status,
    400,
  );
  const vendor = await (
    await api("/admin/vendors", "POST", {
      name: "Jaipur Prints",
      contactPerson: "Asha",
      mobile: "9876543210",
      gstNumber: "08abcde1234f1z5",
    })
  ).json();
  assert.match(vendor.code, /^VND-\d{3}$/);
  assert.equal(vendor.gstNumber, "08ABCDE1234F1Z5");

  // Purchases: stock rises only when goods arrive.
  const made = await api("/admin/purchases", "POST", {
    vendorId: vendor.id,
    purchaseDate: "2026-12-10",
    invoiceNumber: "JP-778",
    additionalCharges: 100,
    items: [
      { variantId: S, quantity: 5, unitCost: 300 },
      { variantId: L, quantity: 3, unitCost: 320 },
    ],
  });
  assert.equal(made.status, 201);
  let po = await made.json();
  assert.equal(po.total, 2560);
  assert.equal(po.status, "ordered");
  assert.equal(po.paymentStatus, "unpaid");
  const line = (variantId: string) =>
    po.items.find((i: { variantId: string }) => i.variantId === variantId).id;
  const inventory = async () =>
    (await (await api("/admin/inventory")).json()) as Row[];
  const row = async (id: string) =>
    (await inventory()).find((r) => r.id === id)!;
  assert.equal((await row(S)).onHand, 2);
  po = await (
    await api(`/admin/purchases/${po.id}/receive`, "POST", {
      items: [{ id: line(S), quantity: 2 }],
    })
  ).json();
  assert.equal(po.status, "partially_received");
  assert.equal((await row(S)).onHand, 4);
  assert.equal(
    (
      await api(`/admin/purchases/${po.id}/receive`, "POST", {
        items: [{ id: line(S), quantity: 4 }],
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await api(`/admin/purchases/${po.id}`, "PUT", {
        vendorId: vendor.id,
        purchaseDate: "2026-12-10",
        items: [{ variantId: S, quantity: 1, unitCost: 1 }],
      })
    ).status,
    409,
  );
  po = await (
    await api(`/admin/purchases/${po.id}/receive`, "POST", {
      items: [
        { id: line(S), quantity: 3 },
        { id: line(L), quantity: 3 },
      ],
    })
  ).json();
  assert.equal(po.status, "received");
  assert.equal(
    (
      await api(`/admin/purchases/${po.id}/payment`, "POST", {
        amountPaid: 3000,
      })
    ).status,
    400,
  );
  po = await (
    await api(`/admin/purchases/${po.id}/payment`, "POST", { amountPaid: 1000 })
  ).json();
  assert.equal(po.paymentStatus, "partial");
  let vendors = await (await api("/admin/vendors")).json();
  assert.equal(
    vendors.find((v: { id: string }) => v.id === vendor.id).due,
    1560,
  );
  await api(`/admin/purchases/${po.id}/payment`, "POST", { amountPaid: 2560 });
  vendors = await (await api("/admin/vendors")).json();
  assert.equal(vendors.find((v: { id: string }) => v.id === vendor.id).due, 0);

  // A cancelled purchase that never arrived owes nothing.
  const spare = await (
    await api("/admin/purchases", "POST", {
      vendorId: vendor.id,
      purchaseDate: "2026-12-11",
      status: "draft",
      items: [{ variantId: L, quantity: 2, unitCost: 310 }],
    })
  ).json();
  assert.equal(
    (
      await api(`/admin/purchases/${spare.id}/status`, "POST", {
        status: "ordered",
      })
    ).status,
    200,
  );
  const cancelled = await (
    await api(`/admin/purchases/${spare.id}/status`, "POST", {
      status: "cancelled",
    })
  ).json();
  assert.equal(cancelled.payable, 0);

  // Adjustments need a reason; a physical count corrects to the number.
  assert.equal(
    (
      await api(`/admin/inventory/${L}/adjust`, "POST", {
        type: "damage",
        quantity: 1,
        reason: "",
      })
    ).status,
    400,
  );
  await api(`/admin/inventory/${L}/adjust`, "POST", {
    type: "damage",
    quantity: 1,
    reason: "Stain on sleeve",
  });
  await api(`/admin/inventory/${S}/adjust`, "POST", {
    type: "count",
    counted: 6,
    reason: "Monthly count",
  });
  const s = await row(S);
  assert.equal(s.onHand, 6);
  assert.deepEqual(s.totals, { opening: 2, purchase: 5, adjustment: -1 });
  assert.equal((await row(L)).onHand, 3);

  // Orders hold stock; shipping takes it off the shelf; returns put it back.
  const account = await api(
    "/customer/register",
    "POST",
    {
      name: "Stock Shopper",
      email: "stock@test.local",
      password: "customer-test-password",
    },
    "",
  );
  const shopper = account.headers.get("set-cookie")!.split(";")[0];
  const bag = [
    { productId: product.id, size: "S", color: "Blue", quantity: 7 },
  ];
  await api("/customer/cart", "PUT", bag, shopper);
  const tooMany = await (
    await api("/customer/checkout", "GET", undefined, shopper)
  ).json();
  assert.equal(tooMany.lines[0].error, "Only 6 left in size S.");
  await api("/customer/cart", "PUT", [{ ...bag[0], quantity: 2 }], shopper);
  const placed = await api(
    "/customer/orders",
    "POST",
    {
      address: {
        name: "Stock Shopper",
        phone: "9876543210",
        line: "12 Stock Lane",
        city: "Pune",
        state: "Maharashtra",
        pin: "411001",
      },
      paymentMethod: "cod",
      idempotencyKey: randomUUID(),
    },
    shopper,
  );
  assert.equal(placed.status, 201);
  const order = (await placed.json()).order;
  assert.equal(order.items[0].sku, sku("S").sku);
  assert.deepEqual(
    [(await row(S)).onHand, (await row(S)).reserved, (await row(S)).available],
    [6, 2, 4],
  );
  assert.equal(
    (
      await api(`/admin/inventory/${S}/adjust`, "POST", {
        type: "adjustment",
        quantity: -5,
        reason: "Testing the hold",
      })
    ).status,
    409,
  );
  for (const status of ["packed", "shipped", "delivered", "returned"])
    assert.equal(
      (
        await api(`/admin/orders/${order.id}`, "PATCH", {
          status,
          ...(status === "shipped"
            ? { courier: "Delhivery", trackingNumber: "INV1" }
            : {}),
        })
      ).status,
      200,
    );
  const after = await row(S);
  assert.deepEqual([after.onHand, after.reserved], [6, 0]);
  assert.equal(after.totals.sale, -2);
  assert.equal(after.totals.return, 2);
  const moves = await (await api(`/admin/inventory/${S}/moves`)).json();
  assert.equal(moves[0].type, "return");
  assert.equal(moves[1].orderId, order.id);

  const summary = await (await api("/admin/inventory/summary")).json();
  assert.ok(summary.skus >= 2);
  assert.equal(summary.vendorDue, 0);

  // History is never deleted.
  assert.equal(
    (await api(`/admin/products/${product.id}`, "DELETE")).status,
    409,
  );
  assert.equal(
    (await api(`/admin/vendors/${vendor.id}`, "DELETE")).status,
    409,
  );

  // The inventory role runs stock but cannot delete.
  await api("/admin/team", "POST", {
    name: "Stock keeper",
    email: "stock-keeper@test.local",
    role: "inventory",
    active: true,
    password: "staff-password",
  });
  const keeper = (
    await api("/auth/login", "POST", {
      email: "stock-keeper@test.local",
      password: "staff-password",
    })
  ).headers
    .get("set-cookie")!
    .split(";")[0];
  assert.equal(
    (await api("/admin/inventory", "GET", undefined, keeper)).status,
    200,
  );
  assert.equal(
    (await api(`/admin/variants/${S}`, "PATCH", { minStock: 5 }, keeper))
      .status,
    200,
  );
  assert.equal(
    (await api(`/admin/vendors/${vendor.id}`, "DELETE", undefined, keeper))
      .status,
    403,
  );
  assert.equal(
    (await api("/admin/coupons", "GET", undefined, keeper)).status,
    403,
  );
}
