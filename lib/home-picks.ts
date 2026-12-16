import type { Product } from "./types";

// Homepage rails share one picker so a product never appears in two rails.
// A rail with too few fresh products is dropped rather than padded with
// repeats; the full collection further down still lists everything.
export function productPicker({ max = 8, min = 4 } = {}) {
  const shown = new Set<string>();
  return (list: Product[]) => {
    const fresh = list.filter((p) => !shown.has(p.id)).slice(0, max);
    if (fresh.length < min) return [];
    fresh.forEach((p) => shown.add(p.id));
    return fresh;
  };
}

// A second photo (another angle) for category tiles, so they do not look like
// the product cards in the rails. Falls back to the main photo.
export const altPhoto = (p: Product) =>
  p.gallery.find((src) => src !== p.image) || p.image;
