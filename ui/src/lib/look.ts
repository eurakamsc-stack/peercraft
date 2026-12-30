import { SITE as SITE_URL } from "./site";
import { saved } from "./toast";
// Shop appearance (free for every shop): colour theme, slideshow / collage banner,
// featured area layout. Stored on the PeerCraft site (web/src/shoplook.js), proven
// with the shop's move secret (movekey.ts), so it works without a breaking update.
import { moveSecret } from "./movekey";

const SITE = SITE_URL;
export type LookImage = { id: string; link: string; text: string; x: number; y: number };
export type AboutPhoto = { id: string; text: string };
export type Person = { id: string; name: string; role: string; text: string };
export type About = { video: string; photos: AboutPhoto[]; team: Person[] };
export const MAX_ABOUT_PHOTOS = 5, MAX_TEAM = 10;
export const emptyAbout = (): About => ({ video: "", photos: [], team: [] });
export type Look = {
  color: string;
  banner: { kind: "one" | "carousel" | "collage"; images: LookImage[] };
  featured: { layout: "row" | "mixed"; items: string[] };
  /** The seller turned on Klarna in their own Stripe account (buyers can pay in instalments). */
  klarna?: boolean; tax?: boolean; taxc?: string; taxp?: string; taxids?: Record<string, string>;
  /** The shop's pages elsewhere (https addresses) and a note every buyer sees on the order page. */
  links?: Record<string, string>; thanks?: string;
  /** What the "About" tab adds to the shop's text: a video, workshop photos, the people behind the shop. */
  about?: About;
  /** Gift cards sold on the website (web/src/giftcard.js): amounts in cents. */
  gift?: { on: boolean; amounts: number[] };
  at?: number;
};
export const emptyLook = (): Look => ({ color: "", banner: { kind: "one", images: [] }, featured: { layout: "row", items: [] }, links: {}, thanks: "", about: emptyAbout() });
/** Same places and rules as `place` in web/src/shoplook.js. */
export const PLACES: [string, string, string][] = [["instagram", "Instagram", "https://www.instagram.com/"], ["facebook", "Facebook", "https://www.facebook.com/"],
  ["pinterest", "Pinterest", "https://www.pinterest.com/"], ["tiktok", "TikTok", "https://www.tiktok.com/@"], ["youtube", "YouTube", "https://www.youtube.com/@"], ["site", "", "https://"]];
const HOSTS: Record<string, RegExp> = { instagram: /(^|\.)instagram\.com$/, facebook: /(^|\.)facebook\.com$/, pinterest: /(^|\.)pinterest\.[a-z.]{2,6}$/, tiktok: /(^|\.)tiktok\.com$/, youtube: /(^|\.)youtube\.com$/, site: /\./ };
/** The address as it will be saved: "@ayse" becomes the full Instagram address; "" when it can't be used. */
export function placeUrl(k: string, typed: string): string {
  let v = typed.trim();
  if (!v) return "";
  if (k !== "site" && /^@?[\w.-]+$/.test(v) && !/\.(com|ca|fr)$/i.test(v)) v = PLACES.find(p => p[0] === k)![2] + v.replace(/^@/, "");
  v = v.replace(/^http:/i, "https:");
  if (!/^https:/i.test(v)) v = "https://" + v;
  try { const u = new URL(v); return !u.username && !u.port && HOSTS[k].test(u.hostname) && u.href.length <= 200 ? u.href : ""; } catch { return ""; }
}

const VIDEO = /^((www\.|m\.)?youtube\.com|youtu\.be|(www\.|player\.)?vimeo\.com|(www\.)?instagram\.com|(www\.|vm\.)?tiktok\.com|(www\.)?facebook\.com|fb\.watch)$/;
/** A video's address as it will be saved; "" when it is not on a site we know (same rule as `video` in web/src/shoplook.js). */
export function videoUrl(typed: string): string {
  let v = typed.trim().replace(/^http:/i, "https:");
  if (!v) return "";
  if (!/^https:/i.test(v)) v = "https://" + v;
  try { const u = new URL(v); return !u.username && !u.port && VIDEO.test(u.hostname) && u.href.length <= 300 ? u.href : ""; } catch { return ""; }
}

const cache = new Map<string, Look | null>();
export async function loadLook(storeId: string, fresh = false): Promise<Look | null> {
  if (!fresh && cache.has(storeId)) return cache.get(storeId)!;
  try {
    const r = await fetch(`${SITE}/api/shop/look/${encodeURIComponent(storeId)}`, { cache: fresh ? "no-store" : "default" });
    const look = r.ok ? ((await r.json()).look as Look | null) : null;
    cache.set(storeId, look);
    return look;
  } catch { return null; }
}
export const lookImageUrl = (storeId: string, id: string) => `${SITE}/api/shop/look/${encodeURIComponent(storeId)}/img/${id}`;

export async function uploadLookImage(storeId: string, dataUrl: string): Promise<string> {
  const r = await fetch(`${SITE}/api/shop/look/img`, { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ store: storeId, secret: moveSecret(), data: dataUrl }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
  return j.id;
}
export async function saveLook(storeId: string, look: Look): Promise<Look> {
  const r = await fetch(`${SITE}/api/shop/look`, { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ store: storeId, secret: moveSecret(), look }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
  cache.set(storeId, j.look);
  saved();
  return j.look;
}

// ---- colours ----
const hex = (r: number, g: number, b: number) => "#" + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, "0")).join("");
const rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
function lum(h: string) {
  const [r, g, b] = rgb(h).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
/** White or near-black text, whichever reads better on the colour. */
export const textOn = (c: string) => (contrast(c, "#ffffff") >= contrast(c, "#1b1b1b") ? "#ffffff" : "#1b1b1b");

function hsl(h: string): [number, number, number] {
  const [r, g, b] = rgb(h).map(v => v / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const hh = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [hh * 60, s, l];
}
function fromHsl(h: number, s: number, l: number) {
  const k = (n: number) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return hex(f(0) * 255, f(8) * 255, f(4) * 255);
}

/** Up to 6 soft colours that suit the shop, taken from its banner and logo. Like a paint
 *  chart: light, calm tones, so the shop name stays easy to read in dark text. */
export async function suggestColors(images: string[]): Promise<string[]> {
  const buckets = new Map<string, { n: number; r: number; g: number; b: number }>();
  for (const src of images.filter(Boolean)) {
    try {
      const img = new Image();
      img.crossOrigin = "anonymous";
      await new Promise((ok, bad) => { img.onload = ok; img.onerror = bad; img.src = src; });
      const c = document.createElement("canvas"); c.width = 64; c.height = 64;
      const x = c.getContext("2d")!; x.drawImage(img, 0, 0, 64, 64);
      const d = x.getImageData(0, 0, 64, 64).data;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 200) continue;
        const k = [d[i] >> 5, d[i + 1] >> 5, d[i + 2] >> 5].join();
        const e = buckets.get(k) ?? { n: 0, r: 0, g: 0, b: 0 };
        e.n++; e.r += d[i]; e.g += d[i + 1]; e.b += d[i + 2]; buckets.set(k, e);
      }
    } catch {}
  }
  const out: string[] = [];
  for (const e of [...buckets.values()].sort((a, b) => b.n - a.n)) {
    const [h, sat, l] = hsl(hex(e.r / e.n, e.g / e.n, e.b / e.n));
    if (l < 0.06 || l > 0.97) continue;
    // Soft version of the photo's colour: gentle saturation, light-to-mid lightness.
    const c = fromHsl(h, Math.min(0.5, Math.max(sat * 0.8, sat < 0.08 ? 0.05 : 0.2)), Math.min(0.88, Math.max(0.66, l)));
    if (out.every(o => Math.abs(hsl(o)[0] - h) > 18 || Math.abs(lum(o) - lum(c)) > 0.06)) out.push(c);
    if (out.length >= 6) break;
  }
  return out;
}
/** Ready-made colours for shops with no banner yet. */
export const BASE_COLORS = ["#f4efe2", "#d9cfc4", "#a8cdbd", "#e9a06c", "#b5b8a3", "#c9a27e", "#c7d4e8", "#e8c4cf"];
