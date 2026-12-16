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
const address = {
  name: "Report Shopper",
  phone: "9876543210",
  line: "5 Report Road",
  city: "Indore",
  state: "Madhya Pradesh",
  pin: "452001",
};

export async function checkReports(api: Api) {
  await api("/admin/categories", "POST", {
    slug: "reports-test",
    label: "Reports test",
    image: "",
    subCategories: [],
    position: 400,
    active: true,
  });
  const product = (await (
    await api("/admin/products", "POST", {
      ...seed[0],
      slug: "reports-test-kurta",
      category: "reports-test",
      published: true,
      price: 600,
      originalPrice: 900,
      sizes: ["S", "M"],
      colors: [],
      openingStock: { "S|": 5 },
    })
  ).json()) as Product;
  const S = product.variants!.find((v) => v.size === "S")!;
  const vendor = await (
    await api("/admin/vendors", "POST", {
      name: "Report Mills",
      mobile: "9812345678",
    })
  ).json();
  const po = await (
    await api("/admin/purchases", "POST", {
      vendorId: vendor.id,
      purchaseDate: new Date().toISOString().slice(0, 10),
      items: [{ variantId: S.id, quantity: 5, unitCost: 200 }],
    })
  ).json();
  await api(`/admin/purchases/${po.id}/receive`, "POST", {
    items: [{ id: po.items[0].id, quantity: 5 }],
  });

  const shopper = (
    await api(
      "/customer/register",
      "POST",
      {
        name: "Report Shopper",
        email: "reports@test.local",
        password: "customer-test-password",
      },
      "",
    )
  ).headers
    .get("set-cookie")!
    .split(";")[0];
  const buy = async (quantity: number) => {
    await api(
      "/customer/cart",
      "PUT",
      [{ productId: product.id, size: "S", color: "", quantity }],
      shopper,
    );
    const placed = await api(
      "/customer/orders",
      "POST",
      { address, paymentMethod: "cod", idempotencyKey: randomUUID() },
      shopper,
    );
    assert.equal(placed.status, 201);
    const order = (await placed.json()).order;
    for (const status of ["packed", "shipped", "delivered"])
      await api(`/admin/orders/${order.id}`, "PATCH", {
        status,
        ...(status === "shipped"
          ? { courier: "DTDC", trackingNumber: "R1" }
          : {}),
      });
    return order;
  };
  await buy(2);
  const back = await buy(1);
  // Came back damaged: booked in, then written off.
  assert.equal(
    (
      await api(`/admin/orders/${back.id}`, "PATCH", {
        status: "returned",
        restock: false,
      })
    ).status,
    200,
  );
  const stockRow = async () =>
    (
      (await (await api("/admin/inventory")).json()) as {
        id: string;
        onHand: number;
        minStock: number;
        totals: Record<string, number>;
      }[]
    ).find((r) => r.id === S.id)!;
  let row = await stockRow();
  assert.equal(row.onHand, 7);
  assert.equal(row.totals.damage, -1);
  assert.equal(row.totals.return, 1);

  const today = new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Kolkata",
  });
  const report = await (
    await api(`/admin/reports?from=${today}&to=${today}`)
  ).json();
  const line = report.products.find(
    (p: { productId: string }) => p.productId === product.id,
  );
  assert.equal(line.units, 2);
  assert.equal(line.revenue, 1200);
  assert.equal(line.cost, 400);
  assert.equal(line.margin, 800);
  assert.equal(line.returns, 1);
  assert.ok(report.sales.returnedUnits >= 1);
  assert.ok(report.skus.some((s: { sku: string }) => s.sku === S.sku));
  assert.ok(
    report.regions.some((r: { state: string }) => r.state === "Madhya Pradesh"),
  );
  const stock = report.stock.find(
    (s: { productId: string }) => s.productId === product.id,
  );
  assert.equal(stock.onHand, 7);
  assert.equal(stock.sold, 2);
  assert.equal(
    report.vendors.find((v: { vendorId: string }) => v.vendorId === vendor.id)
      .billed,
    1000,
  );
  assert.equal(report.daily.length, 1);
  assert.equal(
    (await api("/admin/reports?from=2026-12-10&to=2026-12-01")).status,
    400,
  );

  const lines = await (
    await api(`/admin/reports/sales-lines?from=${today}&to=${today}`)
  ).json();
  assert.ok(
    lines.some(
      (l: { sku: string; status: string }) =>
        l.sku === S.sku && l.status === "returned",
    ),
  );
  const moves = await (
    await api(`/admin/reports/moves?from=${today}&to=${today}`)
  ).json();
  assert.ok(
    moves.some(
      (m: { type: string; reference: string }) =>
        m.type === "damage" && m.reference === back.number,
    ),
  );
  assert.ok(
    moves.some(
      (m: { type: string; reference: string }) =>
        m.type === "purchase" && m.reference === po.code,
    ),
  );

  // Stock count import: preview changes nothing; apply writes valid rows.
  const rows = [
    { sku: S.sku.toLowerCase(), counted: 6, minStock: 2 },
    { sku: "WRK-NOPE-0000-S", counted: 1, minStock: null },
  ];
  const preview = await (
    await api("/admin/inventory/import", "POST", {
      reason: "Year-end count",
      apply: false,
      rows,
    })
  ).json();
  assert.equal(preview.changes, 1);
  assert.equal(preview.errors, 1);
  assert.equal(preview.rows[0].change, -1);
  assert.equal((await stockRow()).onHand, 7);
  const applied = await (
    await api("/admin/inventory/import", "POST", {
      reason: "Year-end count",
      apply: true,
      rows,
    })
  ).json();
  assert.equal(applied.applied, true);
  row = await stockRow();
  assert.equal(row.onHand, 6);
  assert.equal(row.minStock, 2);

  // Reports show revenue, so they stay with admins.
  await api("/admin/team", "POST", {
    name: "Report keeper",
    email: "report-keeper@test.local",
    role: "inventory",
    active: true,
    password: "staff-password",
  });
  const keeper = (
    await api("/auth/login", "POST", {
      email: "report-keeper@test.local",
      password: "staff-password",
    })
  ).headers
    .get("set-cookie")!
    .split(";")[0];
  assert.equal(
    (await api("/admin/reports", "GET", undefined, keeper)).status,
    403,
  );
  assert.equal(
    (
      await api(
        "/admin/inventory/import",
        "POST",
        { reason: "Count", apply: false, rows },
        keeper,
      )
    ).status,
    200,
  );
}
