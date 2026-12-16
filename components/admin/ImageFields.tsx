"use client";
import { useState, type DragEvent } from "react";
import Image from "next/image";
import {
  ArrowLeft,
  ArrowRight,
  ImagePlus,
  Loader2,
  Upload,
  X,
} from "lucide-react";
import { compressImage, fileSize } from "@/lib/compress-image";
import { request } from "./api";

const MAX_PHOTOS = 8;
const move = (list: string[], from: number, to: number) => {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
};

// Runs `task` over `items`, at most `limit` at a time.
async function pool<T>(
  items: T[],
  limit: number,
  task: (item: T, i: number) => Promise<void>,
) {
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      await task(items[i], i);
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, worker),
  );
}

type Pending = { key: string; preview: string; failed: boolean };

export default function ImageFields({
  images,
  onChange,
  onBusy,
}: {
  images: string[];
  onChange: (value: string[]) => void;
  onBusy: (busy: boolean) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [pending, setPending] = useState<Pending[]>([]);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dropping, setDropping] = useState(false);
  const room = MAX_PHOTOS - images.length;

  async function upload(files: FileList | File[] | null) {
    const list = Array.from(files || []).filter(
      (f) => f.type.startsWith("image/") || /\.hei[cf]$/i.test(f.name),
    );
    if (!list.length || busy) return;
    setError("");
    setSaved("");
    if (list.length > room) {
      setError(
        `You can add ${room} more photo${room === 1 ? "" : "s"} (8 per product).`,
      );
      return;
    }
    const items = list.map((f, i) => ({
      key: `${Date.now()}-${i}`,
      preview: URL.createObjectURL(f),
      failed: false,
    }));
    setPending(items);
    setBusy(true);
    onBusy(true);
    const urls: (string | null)[] = [];
    const problems: string[] = [];
    let before = 0;
    let after = 0;
    await pool(list, 3, async (file, i) => {
      try {
        const blob = await compressImage(file);
        const { url } = await request<{ url: string }>("/admin/uploads", {
          method: "POST",
          headers: { "Content-Type": blob.type },
          body: blob,
        });
        urls[i] = url;
        before += file.size;
        after += blob.size;
        setPending((p) => p.filter((x) => x.key !== items[i].key));
      } catch (e) {
        urls[i] = null;
        problems.push((e as Error).message);
        setPending((p) =>
          p.map((x) => (x.key === items[i].key ? { ...x, failed: true } : x)),
        );
      }
    });
    items.forEach((x) => URL.revokeObjectURL(x.preview));
    // Selection order is kept, whichever upload finished first.
    onChange([...images, ...urls.filter((u): u is string => !!u)]);
    setPending([]);
    if (problems.length) setError(problems.join(" "));
    if (after)
      setSaved(
        `Optimised ${fileSize(before)} → ${fileSize(after)} before upload.`,
      );
    setBusy(false);
    onBusy(false);
  }

  const onZoneDrop = (e: DragEvent) => {
    e.preventDefault();
    setDropping(false);
    if (e.dataTransfer.files.length) void upload(e.dataTransfer.files);
  };
  const tileButton =
    "rounded-full bg-white/95 p-1.5 shadow-sm transition hover:bg-white disabled:opacity-40";

  return (
    <section className="panel">
      <h2 className="mb-1 flex items-center gap-2 font-medium">
        <ImagePlus size={18} aria-hidden /> Product photos
        <span className="ml-auto text-xs font-normal text-muted">
          {images.length}/{MAX_PHOTOS}
        </span>
      </h2>
      <p className="mb-5 text-xs text-muted">
        The first photo is the cover. Drag photos (or use the arrows) to change
        the order.
      </p>
      <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
        {images.map((src, i) => (
          <li
            key={`${src}-${i}`}
            draggable={!busy}
            onDragStart={() => setDragFrom(i)}
            onDragEnd={() => setDragFrom(null)}
            onDragOver={(e) => dragFrom !== null && e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (dragFrom !== null && dragFrom !== i)
                onChange(move(images, dragFrom, i));
              setDragFrom(null);
            }}
            className={`group relative aspect-[3/4] overflow-hidden rounded-xl bg-cream ring-1 ring-black/5 transition ${dragFrom === i ? "scale-95 opacity-40" : ""} ${busy ? "" : "cursor-grab active:cursor-grabbing"}`}
          >
            <Image
              src={src}
              alt={`Product photo ${i + 1}`}
              fill
              sizes="180px"
              className="pointer-events-none object-cover"
            />
            <button
              type="button"
              disabled={busy}
              aria-label={`Remove photo ${i + 1}`}
              onClick={() => onChange(images.filter((_, index) => index !== i))}
              className={`absolute right-1.5 top-1.5 ${tileButton}`}
            >
              <X size={13} aria-hidden />
            </button>
            {i === 0 ? (
              <span className="absolute left-1.5 top-1.5 rounded-full bg-ink px-2 py-1 text-[9px] font-semibold text-white">
                Cover
              </span>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => onChange(move(images, i, 0))}
                className="absolute left-1.5 top-1.5 rounded-full bg-white/95 px-2 py-1 text-[9px] font-semibold opacity-0 shadow-sm transition focus-visible:opacity-100 group-hover:opacity-100"
              >
                Set cover
              </button>
            )}
            <div className="absolute inset-x-1.5 bottom-1.5 flex justify-between opacity-0 transition focus-within:opacity-100 group-hover:opacity-100">
              <button
                type="button"
                disabled={busy || i === 0}
                aria-label={`Move photo ${i + 1} earlier`}
                onClick={() => onChange(move(images, i, i - 1))}
                className={tileButton}
              >
                <ArrowLeft size={13} aria-hidden />
              </button>
              <button
                type="button"
                disabled={busy || i === images.length - 1}
                aria-label={`Move photo ${i + 1} later`}
                onClick={() => onChange(move(images, i, i + 1))}
                className={tileButton}
              >
                <ArrowRight size={13} aria-hidden />
              </button>
            </div>
          </li>
        ))}
        {pending.map((p) => (
          <li
            key={p.key}
            className="relative aspect-[3/4] overflow-hidden rounded-xl bg-cream ring-1 ring-black/5"
          >
            <img
              src={p.preview}
              alt=""
              className="h-full w-full object-cover opacity-40"
            />
            <span className="absolute inset-0 grid place-items-center text-[11px] font-semibold">
              {p.failed ? (
                <span className="rounded-full bg-red-50 px-2 py-1 text-red-700">
                  Failed
                </span>
              ) : (
                <Loader2
                  size={20}
                  aria-label="Uploading"
                  className="animate-spin text-olive"
                />
              )}
            </span>
          </li>
        ))}
      </ul>
      <label
        onDragOver={(e) => {
          if (!e.dataTransfer.types.includes("Files")) return;
          e.preventDefault();
          setDropping(true);
        }}
        onDragLeave={() => setDropping(false)}
        onDrop={onZoneDrop}
        className={`mt-4 flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed p-6 text-center text-xs transition ${dropping ? "border-olive bg-cream" : "border-stone-200 hover:border-olive"} ${busy || room <= 0 ? "pointer-events-none opacity-50" : ""}`}
      >
        <Upload size={21} aria-hidden className="text-olive" />
        <span className="font-medium">
          {busy
            ? "Optimising & uploading…"
            : room <= 0
              ? "8 photos added"
              : "Drop photos here or click to choose"}
        </span>
        <span className="text-[10px] text-muted">
          JPEG, PNG or WebP up to 25 MB · resized to 2000px and compressed
          before upload
        </span>
        <input
          aria-label="Upload product photos"
          className="sr-only"
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          disabled={busy || room <= 0}
          onChange={(e) => {
            void upload(e.target.files);
            e.target.value = "";
          }}
        />
      </label>
      {saved && (
        <p role="status" className="mt-3 text-xs text-green-800">
          {saved}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 text-xs text-red-700">
          {error}
        </p>
      )}
    </section>
  );
}
