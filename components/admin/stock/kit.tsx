"use client";
// Small shared pieces for the stock pages, matching the rest of the admin.
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { request } from "../api";

export function useLoad<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setError("");
    try {
      setData(await request<T>(path));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [path]);
  useEffect(() => {
    void load();
  }, [load]);
  return { data, error, load, setData };
}

export const send = <T,>(path: string, method: string, body?: object) =>
  request<T>(path, {
    method,
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

export const rupees = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: n % 1 ? 2 : 0,
  }).format(n);

export const day = (iso: string) =>
  new Date(iso.length === 10 ? `${iso}T00:00:00` : iso).toLocaleDateString(
    "en-IN",
    { day: "numeric", month: "short", year: "numeric" },
  );

export const stamp = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });

export function PageHead({
  eyebrow,
  title,
  text,
  children,
}: {
  eyebrow: string;
  title: string;
  text: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="eyebrow mb-3 text-olive">{eyebrow}</p>
        <h1 className="serif text-3xl md:text-4xl">{title}</h1>
        <p className="mt-3 max-w-2xl text-sm text-muted">{text}</p>
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

const tones = {
  green: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  amber: "bg-amber-50 text-amber-800 ring-amber-200",
  red: "bg-red-50 text-red-700 ring-red-200",
  blue: "bg-sky-50 text-sky-800 ring-sky-200",
  grey: "bg-stone-100 text-stone-600 ring-stone-200",
};
export function Pill({
  tone,
  children,
}: {
  tone: keyof typeof tones;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

export function Alert({
  children,
  onRetry,
}: {
  children: ReactNode;
  onRetry?: () => void;
}) {
  return (
    <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-700">
      {children}{" "}
      {onRetry && (
        <button className="underline" onClick={onRetry}>
          Retry
        </button>
      )}
    </p>
  );
}

// Right-hand panel used for details and forms.
export function Drawer({
  eyebrow,
  title,
  onClose,
  children,
  footer,
  wide,
}: {
  eyebrow: string;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  return (
    <div
      className="fixed inset-0 z-50 !mt-0 flex justify-end bg-black/30 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className={`flex h-full w-full flex-col bg-[#fbfaf7] shadow-2xl ${wide ? "max-w-3xl" : "max-w-xl"}`}
      >
        <header className="flex items-center justify-between gap-4 border-b bg-white px-4 py-4 sm:px-6">
          <div className="min-w-0">
            <p className="eyebrow text-muted">{eyebrow}</p>
            <h2 className="truncate text-xl font-medium">{title}</h2>
          </div>
          <button
            autoFocus
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-2 hover:bg-stone-100"
          >
            <X size={18} aria-hidden />
          </button>
        </header>
        <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
          {children}
        </div>
        {footer && (
          <footer className="flex flex-wrap justify-end gap-2 border-t bg-white px-4 py-3 sm:px-6">
            {footer}
          </footer>
        )}
      </aside>
    </div>
  );
}

export function Stat({
  label,
  value,
  hint,
  tone,
  onClick,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  tone?: "warn" | "bad";
  onClick?: () => void;
}) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      onClick={onClick}
      className={`rounded-xl border p-4 text-left ${tone === "bad" ? "border-red-200 bg-red-50" : tone === "warn" ? "border-amber-200 bg-amber-50" : "bg-white"} ${onClick ? "transition hover:shadow-sm" : ""}`}
    >
      <p className="text-[11px] font-medium text-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      {hint && <p className="mt-1 text-[11px] text-muted">{hint}</p>}
    </Tag>
  );
}
