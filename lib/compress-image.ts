// Browser-only helpers that shrink photos before upload, so a 10 MB phone
// photo travels as a few hundred KB. The server still validates, resizes and
// re-encodes every upload; this only makes uploading fast and lets large
// originals through.

export const MAX_PHOTO_INPUT = 25 * 1024 * 1024; // straight off a phone
export const MAX_PHOTO_UPLOAD = 5 * 1024 * 1024; // the server's limit
const accepted = ["image/jpeg", "image/png", "image/webp"];

export const fileSize = (n: number) =>
  n >= 1048576
    ? `${(n / 1048576).toFixed(1)} MB`
    : `${Math.round(n / 1024)} KB`;

// Fixes phone rotation, caps the long edge (2000px by default) and re-encodes
// as WebP, or JPEG where the browser cannot encode WebP. A small original in
// an accepted format is returned untouched. Throws a readable message.
export async function compressImage(file: File, longEdge = 2000) {
  if (file.size > MAX_PHOTO_INPUT)
    throw new Error(`${file.name} is over 25 MB.`);
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error(
      `${file.name}: this format can't be read. Use JPEG, PNG or WebP (on iPhone: Settings › Camera › Formats › Most Compatible).`,
    );
  }
  const scale = Math.min(1, longEdge / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const encode = (type: string, quality: number) =>
    new Promise<Blob | null>((done) => canvas.toBlob(done, type, quality));
  let blob = await encode("image/webp", 0.86);
  if (!blob || blob.type !== "image/webp")
    blob = await encode("image/jpeg", 0.88);
  if (!blob) throw new Error(`${file.name}: this photo could not be prepared.`);
  const result: Blob =
    blob.size >= file.size && accepted.includes(file.type) ? file : blob;
  if (result.size > MAX_PHOTO_UPLOAD)
    throw new Error(`${file.name} is still over 5 MB after optimising.`);
  return result;
}
