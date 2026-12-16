"use client";
import { useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Plus,
  Trash2,
} from "lucide-react";
import {
  homeLayout,
  homeSectionLabels,
  requiredSections,
  trustIcons,
  type StoreSettings,
  type TrustItem,
} from "@/lib/store-types";
import { request } from "./api";
import {
  Card,
  Field,
  Fields,
  IconButton,
  Notice,
  brandFields,
  footerFields,
  iconLabels,
  newsletterFields,
  outline,
  removeAt,
  replaceAt,
  type IconAction,
  type Setter,
  type Subscriber,
} from "./homepage-kit";

// Everything on the storefront that is not a product or banner: section
// order, top strip, trust strip, footer, social links and newsletter.
export default function HomepagePanel({
  onBanners,
}: {
  onBanners: () => void;
}) {
  const [value, setValue] = useState<StoreSettings | null>(null);
  const [subscribers, setSubscribers] = useState<Subscriber[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    request<StoreSettings>("/admin/settings")
      .then((s) => setValue({ ...s, homeSections: homeLayout(s) }))
      .catch((e) => setError(e.message));
    request<Subscriber[]>("/admin/newsletter")
      .then(setSubscribers)
      .catch(() => undefined);
  }, []);
  if (!value)
    return (
      <p role={error ? "alert" : "status"} className="panel text-sm text-muted">
        {error || "Loading homepage settings…"}
      </p>
    );
  const set: Setter = (key, v) => setValue({ ...value, [key]: v });
  const { homeSections: sections, announcements, trustItems } = value;
  const move = (i: number, d: -1 | 1) => {
    const next = [...sections];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    set("homeSections", next);
  };
  async function save() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await request("/admin/settings", {
        method: "PUT",
        body: JSON.stringify(value),
      });
      setNotice(
        "Saved. The storefront shows your changes on the next page load.",
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function unsubscribe(s: Subscriber) {
    try {
      await request(`/admin/newsletter/${s.id}`, { method: "DELETE" });
      setSubscribers(subscribers.filter((x) => x.id !== s.id));
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function exportCsv() {
    const rows = [
      ["Email", "Subscribed on"],
      ...subscribers.map((s) => [s.email, s.createdAt]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${c}"`).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = `newsletter-subscribers-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }
  return (
    <div className="space-y-6 pb-24">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow mb-3 text-olive">Storefront builder</p>
          <h1 className="serif text-3xl sm:text-4xl">Homepage & Footer</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-muted">
            Arrange the homepage, write the top strip and trust messages, and
            control the footer. Hero and promotion banners have their own editor
            with a live preview.
          </p>
        </div>
        <nav aria-label="Related pages" className="flex flex-wrap gap-2">
          <button type="button" onClick={onBanners} className={outline}>
            <ImageIcon size={15} aria-hidden /> Edit banners
          </button>
          <a href="/" target="_blank" rel="noreferrer" className={outline}>
            <ExternalLink size={15} aria-hidden /> View store
          </a>
        </nav>
      </header>
      <Notice error>{error}</Notice>
      <Notice>{notice}</Notice>

      <div className="grid gap-6 xl:grid-cols-[1.1fr_1fr]">
        <Card
          title="Homepage sections"
          hint="Top to bottom, in the order shoppers see them. The eye hides a section."
        >
          <ol className="divide-y rounded-xl border">
            {sections.map((sec, i) => {
              const name = homeSectionLabels[sec.id];
              const locked = requiredSections.includes(sec.id);
              const shown = { ...sec, visible: !sec.visible };
              const actions: IconAction[] = [
                {
                  icon: ArrowUp,
                  label: `Move ${name} up`,
                  disabled: i === 0,
                  onClick: () => move(i, -1),
                },
                {
                  icon: ArrowDown,
                  label: `Move ${name} down`,
                  disabled: i === sections.length - 1,
                  onClick: () => move(i, 1),
                },
                {
                  icon: sec.visible ? Eye : EyeOff,
                  label: `${sec.visible ? "Hide" : "Show"} ${name}`,
                  pressed: sec.visible,
                  disabled: locked,
                  onClick: () =>
                    set("homeSections", replaceAt(sections, i, shown)),
                },
              ];
              return (
                <li
                  key={sec.id}
                  className={`flex items-center gap-2 px-3 py-2 text-sm transition-colors ${sec.visible ? "" : "bg-stone-50 text-muted"}`}
                >
                  <span className="w-5 text-xs tabular-nums text-muted">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    {name}
                    {locked && (
                      <span className="ml-2 text-[10px] text-muted">
                        (always shown)
                      </span>
                    )}
                  </span>
                  {actions.map((a) => (
                    <IconButton key={a.label} {...a} />
                  ))}
                </li>
              );
            })}
          </ol>
        </Card>

        <div className="space-y-6">
          <Card title="Brand">
            <Fields specs={brandFields} value={value} set={set} />
          </Card>
          <Card
            title="Top strip messages"
            hint="Rotate every 4 seconds. Up to 6."
            action={
              <button
                type="button"
                disabled={announcements.length >= 6}
                onClick={() => set("announcements", [...announcements, ""])}
                className={outline}
              >
                <Plus size={14} aria-hidden /> Add
              </button>
            }
          >
            {!announcements.length && (
              <p className="text-xs text-muted">
                Using: “{value.announcement}”
              </p>
            )}
            {announcements.map((m, i) => (
              <div key={i} className="flex gap-2">
                <Field
                  inline
                  spec={{ label: `Message ${i + 1}`, maxLength: 160 }}
                  value={m}
                  onValue={(v) =>
                    set("announcements", replaceAt(announcements, i, v))
                  }
                />
                <IconButton
                  icon={Trash2}
                  tone="danger"
                  label={`Remove message ${i + 1}`}
                  onClick={() =>
                    set("announcements", removeAt(announcements, i))
                  }
                />
              </div>
            ))}
          </Card>
        </div>
      </div>

      <Card
        title="Trust strip"
        hint={
          trustItems.length
            ? "Your own messages. Only promise what you deliver."
            : "Automatic: built from your delivery and COD settings. Add items to write your own."
        }
        action={
          <>
            {trustItems.length > 0 && (
              <button
                type="button"
                onClick={() => set("trustItems", [])}
                className={outline}
              >
                Use automatic
              </button>
            )}
            <button
              type="button"
              disabled={trustItems.length >= 6}
              onClick={() =>
                set("trustItems", [
                  ...trustItems,
                  { icon: "sparkle", title: "", text: "" },
                ])
              }
              className={outline}
            >
              <Plus size={14} aria-hidden /> Add item
            </button>
          </>
        }
      >
        {trustItems.map((t, i) => {
          const update = (patch: Partial<TrustItem>) =>
            set("trustItems", replaceAt(trustItems, i, { ...t, ...patch }));
          return (
            <div
              key={i}
              className="grid gap-2 sm:grid-cols-[160px_1fr_1fr_auto]"
            >
              <select
                aria-label={`Icon ${i + 1}`}
                className="field mt-0"
                value={t.icon}
                onChange={(e) =>
                  update({ icon: e.target.value as TrustItem["icon"] })
                }
              >
                {trustIcons.map((ic) => (
                  <option key={ic} value={ic}>
                    {iconLabels[ic]}
                  </option>
                ))}
              </select>
              <Field
                inline
                spec={{
                  label: `Title ${i + 1}`,
                  placeholder: "Title",
                  maxLength: 60,
                }}
                value={t.title}
                onValue={(title) => update({ title })}
              />
              <Field
                inline
                spec={{
                  label: `Detail ${i + 1}`,
                  placeholder: "Small detail",
                  maxLength: 80,
                }}
                value={t.text}
                onValue={(text) => update({ text })}
              />
              <IconButton
                icon={Trash2}
                tone="danger"
                label={`Remove item ${i + 1}`}
                onClick={() => set("trustItems", removeAt(trustItems, i))}
              />
            </div>
          );
        })}
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="Footer & social">
          <Fields specs={footerFields} value={value} set={set} />
          <p className="text-xs text-muted">
            Email, phone, address and policy pages are in Store Settings. Empty
            links are hidden.
          </p>
        </Card>
        <Card
          title="Newsletter"
          action={
            <span className="rounded-full bg-cream px-3 py-1 text-xs">
              {subscribers.length} subscriber
              {subscribers.length === 1 ? "" : "s"}
            </span>
          }
        >
          <Fields specs={newsletterFields} value={value} set={set} />
          <div className="max-h-48 overflow-y-auto rounded-xl border">
            {subscribers.length ? (
              <ul className="divide-y text-xs">
                {subscribers.map((s) => (
                  <li
                    key={s.id}
                    className="flex items-center justify-between gap-2 px-3 py-1.5"
                  >
                    <span className="truncate">{s.email}</span>
                    <span className="flex shrink-0 items-center gap-1 text-muted">
                      {new Date(s.createdAt).toLocaleDateString("en-IN")}
                      <IconButton
                        icon={Trash2}
                        tone="mini"
                        label={`Remove ${s.email}`}
                        onClick={() => void unsubscribe(s)}
                      />
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="p-4 text-xs text-muted">No sign-ups yet.</p>
            )}
          </div>
          <button
            type="button"
            disabled={!subscribers.length}
            onClick={exportCsv}
            className={outline}
          >
            <Download size={14} aria-hidden /> Export CSV
          </button>
        </Card>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-white/90 px-5 py-3 backdrop-blur lg:pl-64">
        <div className="mx-auto flex max-w-[1500px] items-center justify-end gap-3">
          <span className="hidden text-xs text-muted sm:inline">
            Changes go live when you save.
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={() => void save()}
            className="btn rounded-lg transition active:scale-[0.98]"
          >
            {busy ? "Saving…" : "Save homepage & footer"}
          </button>
        </div>
      </div>
    </div>
  );
}
