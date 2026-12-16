"use client";
import { useMemo, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Download, Search } from "lucide-react";
import { downloadCsv, stamp } from "./csv";

export type Column<T> = {
  label: string;
  // Raw value: used for sorting, search and the CSV.
  value: (row: T) => string | number | null;
  render?: (row: T) => ReactNode;
  numeric?: boolean;
};

// Sortable, searchable table that exports exactly what it shows.
export default function DataTable<T>({
  title,
  note,
  rows,
  columns,
  file,
  initialSort = 0,
  limit = 100,
}: {
  title: string;
  note?: string;
  rows: T[];
  columns: Column<T>[];
  file: string;
  initialSort?: number;
  limit?: number;
}) {
  const [sort, setSort] = useState({ col: initialSort, desc: true });
  const [query, setQuery] = useState("");
  const [all, setAll] = useState(false);
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? rows.filter((r) =>
          columns.some((c) =>
            String(c.value(r) ?? "")
              .toLowerCase()
              .includes(q),
          ),
        )
      : rows;
    const col = columns[sort.col];
    return [...filtered].sort((a, b) => {
      const x = col.value(a),
        y = col.value(b);
      const n =
        typeof x === "number" || typeof y === "number"
          ? Number(x ?? -Infinity) - Number(y ?? -Infinity)
          : String(x ?? "").localeCompare(String(y ?? ""));
      return sort.desc ? -n : n;
    });
  }, [rows, columns, sort, query]);
  const shown = all ? list : list.slice(0, limit);
  return (
    <section className="overflow-hidden rounded-xl border bg-white">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
        <div>
          <h3 className="text-sm font-medium">{title}</h3>
          {note && <p className="mt-0.5 text-[11px] text-muted">{note}</p>}
        </div>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1.5 rounded-md border px-2">
            <Search size={13} className="text-muted" />
            <input
              aria-label={`Search ${title}`}
              placeholder="Search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-28 py-1.5 text-xs outline-none"
            />
          </label>
          <button
            disabled={!list.length}
            onClick={() =>
              downloadCsv(
                `${file}-${stamp()}`,
                columns.map((c) => c.label),
                list.map((r) => columns.map((c) => c.value(r) ?? "")),
              )
            }
            className="btn-outline !min-h-9 rounded-lg !px-3 !py-1.5"
          >
            <Download size={13} /> CSV
          </button>
        </div>
      </header>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-xs">
          <thead className="bg-stone-50 text-[10px] uppercase tracking-wider text-muted">
            <tr>
              {columns.map((c, i) => (
                <th
                  key={c.label}
                  aria-sort={
                    sort.col === i
                      ? sort.desc
                        ? "descending"
                        : "ascending"
                      : undefined
                  }
                  className={`px-4 py-2.5 font-medium ${c.numeric ? "text-right" : ""}`}
                >
                  <button
                    onClick={() =>
                      setSort((s) => ({
                        col: i,
                        desc: s.col === i ? !s.desc : true,
                      }))
                    }
                    className="inline-flex items-center gap-1 uppercase hover:text-ink"
                  >
                    {c.label}
                    {sort.col === i &&
                      (sort.desc ? (
                        <ArrowDown size={11} />
                      ) : (
                        <ArrowUp size={11} />
                      ))}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {shown.map((r, i) => (
              <tr key={i} className="hover:bg-stone-50/70">
                {columns.map((c) => (
                  <td
                    key={c.label}
                    className={`px-4 py-2.5 ${c.numeric ? "text-right tabular-nums" : ""}`}
                  >
                    {c.render ? c.render(r) : (c.value(r) ?? "—")}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {!list.length && (
          <p className="p-8 text-center text-xs text-muted">
            Nothing to show for this period.
          </p>
        )}
      </div>
      {list.length > limit && (
        <button
          onClick={() => setAll((a) => !a)}
          className="w-full border-t p-3 text-xs text-olive hover:bg-stone-50"
        >
          {all ? "Show fewer" : `Show all ${list.length} rows`}
        </button>
      )}
    </section>
  );
}
