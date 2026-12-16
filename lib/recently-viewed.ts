// Products this browser opened, newest first. Kept on the device only.
const storageKey = "workari-recent-v1";
const LIMIT = 12;
export const RECENT_CHANGED = "workari-recent-changed";

export function readRecent(): string[] {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(storageKey) || "[]");
    return Array.isArray(ids)
      ? ids.filter((i): i is string => typeof i === "string").slice(0, LIMIT)
      : [];
  } catch {
    return [];
  }
}

export function recordView(productId: string) {
  const next = [productId, ...readRecent().filter((i) => i !== productId)];
  localStorage.setItem(storageKey, JSON.stringify(next.slice(0, LIMIT)));
  window.dispatchEvent(new Event(RECENT_CHANGED));
}

export function clearRecent() {
  localStorage.removeItem(storageKey);
  window.dispatchEvent(new Event(RECENT_CHANGED));
}
