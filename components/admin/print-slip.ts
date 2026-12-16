import { money } from "@/lib/types";
import type { Order } from "@/lib/orders";

export const when = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Opens a printable packing slip / invoice for one order in a new window.
export function printSlip(o: Order) {
  const w = window.open("", "_blank", "width=800,height=900");
  if (!w) return;
  w.document
    .write(`<!doctype html><html><head><title>${esc(o.number)}</title><style>
    body{font:14px/1.5 Arial,sans-serif;color:#222;margin:40px}h1{font-size:20px;margin:0}
    table{width:100%;border-collapse:collapse;margin:24px 0}td,th{border-bottom:1px solid #ddd;padding:8px;text-align:left}
    .r{text-align:right}.muted{color:#777}.grid{display:flex;justify-content:space-between;gap:24px}
  </style></head><body>
  <div class="grid"><div><h1>Packing slip / invoice</h1><p class="muted">Order ${esc(o.number)} · ${esc(when(o.placedAt))}</p></div>
  <div class="r"><strong>${o.paymentMethod === "cod" ? `COLLECT ${esc(money(o.total))}` : "PREPAID"}</strong></div></div>
  <p><strong>Ship to</strong><br>${esc(o.address.name)}<br>${esc(o.address.line)}<br>${esc(o.address.city)}, ${esc(o.address.state)} – ${esc(o.address.pin)}<br>Mobile ${esc(o.address.phone)}</p>
  <table><thead><tr><th>Item</th><th>SKU</th><th>Size</th><th>Colour</th><th class="r">Qty</th><th class="r">Price</th><th class="r">Amount</th></tr></thead><tbody>
  ${o.items.map((i) => `<tr><td>${esc(i.name)}</td><td>${esc(i.sku || "")}</td><td>${esc(i.size)}</td><td>${esc(i.color)}</td><td class="r">${i.quantity}</td><td class="r">${esc(money(i.unitPrice))}</td><td class="r">${esc(money(i.unitPrice * i.quantity))}</td></tr>`).join("")}
  </tbody></table>
  <p class="r">Subtotal ${esc(money(o.subtotal))}<br>Delivery ${esc(money(o.shippingFee))}${o.codFee ? `<br>COD fee ${esc(money(o.codFee))}` : ""}${o.discount ? `<br>Coupon ${esc(o.couponCode)} −${esc(money(o.discount))}` : ""}<br><strong>Total ${esc(money(o.total))}</strong></p>
  <script>window.print()</script></body></html>`);
  w.document.close();
}
