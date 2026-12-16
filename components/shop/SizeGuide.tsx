"use client";
import { useRef, useState } from "react";
import { Ruler, X } from "lucide-react";
import {
  measure,
  measurePoints,
  type SizeRow,
  type Unit,
} from "@/lib/size-guide";

// "Size guide" link that opens the measurement chart. Picking a row selects
// that size on the product.
export default function SizeGuide({
  rows,
  selected,
  onSelect,
}: {
  rows: SizeRow[];
  selected: string;
  onSelect: (size: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [unit, setUnit] = useState<Unit>("in");
  const pick = (size: string) => {
    onSelect(size);
    dialog.current?.close();
  };
  return (
    <>
      <button
        type="button"
        onClick={() => dialog.current?.showModal()}
        className="flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-bold text-[#ff3f6c] transition hover:bg-[#fff0f3]"
      >
        <Ruler size={14} aria-hidden /> Size guide
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="size-guide-title"
        onClick={(e) => e.target === dialog.current && dialog.current.close()}
        className="m-auto w-[min(100%-2rem,560px)] rounded-3xl p-0 text-[#282c3f] shadow-2xl backdrop:bg-black/40 backdrop:backdrop-blur-sm"
      >
        <div className="max-h-[85vh] overflow-y-auto p-5 sm:p-7">
          <header className="flex items-start justify-between gap-4">
            <div>
              <h2 id="size-guide-title" className="text-lg font-bold">
                Size guide
              </h2>
              <p className="mt-1 text-xs text-[#7b8190]">
                Body measurements. Tap a size to select it.
              </p>
            </div>
            <button
              type="button"
              aria-label="Close size guide"
              onClick={() => dialog.current?.close()}
              className="rounded-full p-2 transition hover:bg-[#f5f6f8]"
            >
              <X size={18} aria-hidden />
            </button>
          </header>

          <div
            role="group"
            aria-label="Unit"
            className="mt-5 inline-flex rounded-full bg-[#f5f6f8] p-1 text-xs font-bold"
          >
            {(["in", "cm"] as const).map((u) => (
              <button
                key={u}
                type="button"
                aria-pressed={unit === u}
                onClick={() => setUnit(u)}
                className={`rounded-full px-4 py-1.5 transition ${unit === u ? "bg-white text-[#282c3f] shadow-sm" : "text-[#7b8190]"}`}
              >
                {u === "in" ? "Inches" : "Centimetres"}
              </button>
            ))}
          </div>

          <table className="mt-4 w-full overflow-hidden rounded-2xl text-center text-sm">
            <thead className="bg-[#f5f6f8] text-[11px] uppercase tracking-wider text-[#7b8190]">
              <tr>
                <th scope="col" className="py-3 font-bold">
                  Size
                </th>
                {measurePoints.map(([key, label]) => (
                  <th key={key} scope="col" className="py-3 font-bold">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const active = r.size === selected;
                return (
                  <tr
                    key={r.size}
                    onClick={() => pick(r.size)}
                    className={`cursor-pointer border-b border-[#eef0f3] tabular-nums transition last:border-0 ${active ? "bg-[#fff0f3] font-bold text-[#c62f57]" : "hover:bg-[#fafbfc]"}`}
                  >
                    <th scope="row" className="py-1.5">
                      <button
                        type="button"
                        aria-label={`Select size ${r.size}`}
                        aria-pressed={active}
                        onClick={(e) => {
                          e.stopPropagation();
                          pick(r.size);
                        }}
                        className="min-w-12 rounded-lg px-3 py-1.5 font-bold transition hover:bg-white"
                      >
                        {r.size}
                      </button>
                    </th>
                    {measurePoints.map(([key]) => (
                      <td key={key} className="py-3">
                        {measure(r[key], unit)}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>

          <section className="mt-6 rounded-2xl bg-[#f8f6f3] p-4 sm:p-5">
            <h3 className="text-sm font-bold">How to measure</h3>
            <ul className="mt-3 space-y-2.5 text-xs leading-5 text-[#5f6675]">
              {measurePoints.map(([key, label, how]) => (
                <li key={key} className="flex gap-3">
                  <span className="w-12 shrink-0 font-bold text-[#282c3f]">
                    {label}
                  </span>
                  {how}
                </li>
              ))}
            </ul>
            <p className="mt-4 border-t border-[#ebe5df] pt-3 text-xs leading-5 text-[#5f6675]">
              Between two sizes? Choose the larger one for a relaxed fit. Use a
              soft tape over light clothing and keep it snug, not tight.
            </p>
          </section>
        </div>
      </dialog>
    </>
  );
}
