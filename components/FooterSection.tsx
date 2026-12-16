"use client";
import { useState, type ReactNode } from "react";
import { ArrowUp, ChevronDown } from "lucide-react";

// A footer column: a tap-to-open accordion on phones, always open from the
// large breakpoint up. Links stay in the page either way, so search engines
// still see them.
export default function FooterSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <section className="border-b border-[#f0dde3] lg:border-0">
      <h2>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex w-full items-center justify-between py-4 text-left text-[11px] font-bold uppercase tracking-[.2em] text-[#3d1f35] lg:pointer-events-none lg:mb-4 lg:py-0"
        >
          {title}
          <ChevronDown
            size={16}
            aria-hidden
            className={`transition-transform lg:hidden ${open ? "rotate-180" : ""}`}
          />
        </button>
      </h2>
      <div className={`${open ? "block" : "hidden"} pb-5 lg:block lg:pb-0`}>
        {children}
      </div>
    </section>
  );
}

export function BackToTop() {
  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      className="inline-flex items-center gap-1.5 rounded-full border border-[#ecd9df] bg-white px-3 py-1.5 font-semibold text-[#5c4053] transition hover:border-[#ff3f6c] hover:text-[#ff3f6c]"
    >
      <ArrowUp size={13} aria-hidden /> Back to top
    </button>
  );
}
