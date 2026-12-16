"use client";
import { type ChangeEvent, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import type { StoreSettings, TrustItem } from "@/lib/store-types";

// Building blocks and field config for the homepage builder panel.
export type Subscriber = { id: string; email: string; createdAt: string };
export type Setter = <K extends keyof StoreSettings>(
  k: K,
  v: StoreSettings[K],
) => void;
export type TextKey = {
  [K in keyof StoreSettings]: StoreSettings[K] extends string ? K : never;
}[keyof StoreSettings];
export type Spec = {
  label: string;
  rows?: number;
  type?: "url";
  placeholder?: string;
  maxLength?: number;
  numeric?: boolean;
  wide?: boolean;
};
export type FieldSpec = Spec & { key: TextKey; clean?: (v: string) => string };

export const iconLabels: Record<TrustItem["icon"], string> = {
  truck: "Delivery truck",
  cod: "Cash",
  secure: "Shield",
  track: "Parcel",
  returns: "Returns",
  gift: "Gift",
  sparkle: "Sparkle",
  heart: "Heart",
};
export const link = (key: TextKey, label: string): FieldSpec => ({
  key,
  label,
  type: "url",
  placeholder: "https://",
});
export const brandFields: FieldSpec[] = [
  { key: "storeName", label: "Store name" },
  { key: "tagline", label: "Tagline under the logo" },
];
export const footerFields: FieldSpec[] = [
  { key: "footerText", label: "Footer description", rows: 2, wide: true },
  link("instagramUrl", "Instagram link"),
  link("facebookUrl", "Facebook link"),
  link("youtubeUrl", "YouTube link"),
  link("pinterestUrl", "Pinterest link"),
  link("linkedinUrl", "LinkedIn link"),
  link("xUrl", "X (Twitter) link"),
  {
    key: "whatsappNumber",
    label: "WhatsApp number (with country code)",
    numeric: true,
    placeholder: "917004023078",
    clean: (v) => v.replace(/[^\d+]/g, ""),
  },
];
export const newsletterFields: FieldSpec[] = [
  { key: "newsletterTitle", label: "Heading", maxLength: 80, wide: true },
  {
    key: "newsletterText",
    label: "Text (say what people will receive)",
    rows: 2,
    maxLength: 200,
    wide: true,
  },
];
export const outline = "btn-outline rounded-lg transition active:scale-[0.98]";
export const removeAt = <T,>(list: T[], i: number) =>
  list.filter((_, j) => j !== i);
export const replaceAt = <T,>(list: T[], i: number, v: T) =>
  list.map((x, j) => (j === i ? v : x));

export function Card(p: {
  title: string;
  hint?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="panel space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-medium">{p.title}</h2>
          {p.hint && <p className="mt-0.5 text-xs text-muted">{p.hint}</p>}
        </div>
        {p.action && <div className="flex flex-wrap gap-2">{p.action}</div>}
      </header>
      {p.children}
    </section>
  );
}

export const tones = {
  ghost: "h-8 w-8 hover:bg-cream",
  danger: "self-stretch border px-3 text-red-700 hover:bg-red-50",
  mini: "h-7 w-7 text-red-700 hover:bg-red-50",
};
export type IconAction = {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  pressed?: boolean;
  tone?: keyof typeof tones;
};
export function IconButton({
  icon: Icon,
  label,
  pressed,
  tone = "ghost",
  ...rest
}: IconAction) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      className={`grid shrink-0 place-items-center rounded-lg transition active:scale-95 ${tones[tone]}`}
      {...rest}
    >
      <Icon size={tone === "mini" ? 13 : 15} aria-hidden />
    </button>
  );
}

// A labelled input or textarea. `inline` drops the visible label, which then
// becomes the accessible name, for rows of fields.
export function Field(p: {
  spec: Spec;
  value: string;
  onValue: (v: string) => void;
  inline?: boolean;
}) {
  const { label, rows, wide, numeric, ...attrs } = p.spec;
  const props = {
    ...attrs,
    value: p.value,
    inputMode: numeric ? ("numeric" as const) : undefined,
    "aria-label": p.inline ? label : undefined,
    className: `field transition ${p.inline ? "mt-0" : ""}`,
    onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      p.onValue(e.target.value),
  };
  const control = rows ? (
    <textarea rows={rows} {...props} />
  ) : (
    <input {...props} />
  );
  if (p.inline) return control;
  return (
    <label className={`label ${wide ? "sm:col-span-2" : ""}`}>
      {label}
      {control}
    </label>
  );
}

export function Fields(p: {
  specs: FieldSpec[];
  value: StoreSettings;
  set: Setter;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {p.specs.map(({ key, clean, ...spec }) => (
        <Field
          key={key}
          spec={spec}
          value={p.value[key]}
          onValue={(v) => p.set(key, clean ? clean(v) : v)}
        />
      ))}
    </div>
  );
}

export function Notice({
  error,
  children,
}: {
  error?: boolean;
  children: string;
}) {
  if (!children) return null;
  const tone = error ? "bg-red-50 text-red-700" : "bg-green-50 text-green-800";
  return (
    <p
      role={error ? "alert" : "status"}
      className={`rounded-lg p-4 text-sm ${tone}`}
    >
      {children}
    </p>
  );
}
