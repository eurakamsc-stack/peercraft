// Pictures the site serves from its own address: only these plain photo types, and never in a
// way the browser could treat as a page (no SVG or HTML, nosniff, no scripts, no frames).
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"];
/** The type as it should be served, or "" when it is not a plain photo type. */
export function photoType(t) {
  const x = String(t || "").split(";")[0].trim().toLowerCase();
  return PHOTO_TYPES.includes(x) ? x : x === "image/jpg" ? "image/jpeg" : "";
}
export const photoHeaders = type => ({
  "content-type": type,
  "x-content-type-options": "nosniff",
  "content-security-policy": "default-src 'none'; sandbox",
});
