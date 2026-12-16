"use client";
import type { ProductVariant } from "@/lib/types";

// Sizes × colours of the product being edited. Existing SKUs show their
// shelf count (changed from Inventory, with a reason); new ones take an
// opening count that is recorded once when the product is saved.
export default function VariantStock({
  sizes,
  colors,
  variants,
  opening,
  onOpening,
}: {
  sizes: string[];
  colors: string[];
  variants: ProductVariant[];
  opening: Record<string, number>;
  onOpening: (value: Record<string, number>) => void;
}) {
  const combos = (sizes.length ? sizes : [""]).flatMap((size) =>
    (colors.length ? colors : [""]).map((color) => ({ size, color })),
  );
  const retired = variants.filter(
    (v) => !combos.some((c) => c.size === v.size && c.color === v.color),
  );
  const total =
    combos.reduce((s, c) => {
      const v = variants.find((v) => v.size === c.size && v.color === c.color);
      return s + (v ? v.onHand || 0 : opening[`${c.size}|${c.color}`] || 0);
    }, 0) || 0;
  return (
    <section className="panel">
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 className="font-medium">Stock by size</h2>
        <span className="text-xs text-muted">{total} units</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="text-[10px] uppercase tracking-wider text-muted">
            <tr>
              <th className="py-2 font-medium">Size · colour</th>
              <th className="py-2 font-medium">SKU</th>
              <th className="w-28 py-2 font-medium">Stock</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {combos.map(({ size, color }) => {
              const key = `${size}|${color}`;
              const v = variants.find(
                (v) => v.size === size && v.color === color,
              );
              return (
                <tr key={key}>
                  <td className="py-2 pr-2">
                    {[size || "One size", color].filter(Boolean).join(" · ")}
                  </td>
                  <td className="py-2 pr-2 font-mono text-[10px] text-muted">
                    {v?.sku || "Created on save"}
                  </td>
                  <td className="py-2">
                    {v ? (
                      <span
                        className="tabular-nums"
                        title="Change stock from Inventory & SKUs"
                      >
                        {v.onHand} on shelf
                        {v.reserved ? `, ${v.reserved} held` : ""}
                      </span>
                    ) : (
                      <input
                        type="number"
                        aria-label={`Opening stock for ${size || "one size"} ${color}`}
                        min={0}
                        max={100000}
                        placeholder="0"
                        className="w-24 rounded-md border px-2 py-1.5"
                        value={opening[key] || ""}
                        onChange={(e) =>
                          onOpening({
                            ...opening,
                            [key]: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                      />
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-xs leading-5 text-muted">
        Enter units already on your shelf for new sizes. After that, stock rises
        through Purchases and changes with orders. Corrections are made in
        Inventory & SKUs with a reason.
      </p>
      {retired.some((v) => v.onHand) && (
        <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-800">
          Removed sizes still have stock:{" "}
          {retired
            .filter((v) => v.onHand)
            .map((v) => `${v.sku} (${v.onHand})`)
            .join(", ")}
          . They are hidden from shoppers; add the size back to sell them.
        </p>
      )}
    </section>
  );
}
