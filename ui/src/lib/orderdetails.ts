// What the buyer wrote in the personalization boxes and the files they sent, as one JSON text.
// The network seals it, so only the buyer and the seller can read it (see place_order).
//   { a: ["answer of box 1", ...], f: [{ b: box, n: name, m: mime, h: hash, k: key }] }
// Files sent from the website have `w` (an id on peer-craft.com) instead of `h`: the site
// only holds the locked file (AES-GCM, the first 12 bytes are the nonce), never its key.
import { SITE as SITE_URL } from "./site";
import { decodeHashFromBase64, encodeHashToBase64, type ActionHash } from "@holochain/client";
import type { Api, Item, Order } from "./api";

const SITE = SITE_URL;
/** Longest answer in one box, in characters. */
export const ANSWER_MAX = 1024;
/** Largest file a buyer can send (3 MB). */
export const ORDER_FILE_MAX = 3_000_000;

export type BuyerFile = { box: number; name: string; mime: string; data: Uint8Array };
export type Sent = { answers: string[]; files: BuyerFile[] };
type FileRef = { b: number; n: string; m: string; h?: string; w?: string; k: string };
export type Details = { answers: string[]; files: FileRef[] };

const toB64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const fromB64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));

/** Which boxes the buyer filled in, with text or a file. */
export const answeredBoxes = (boxes: number, s: Sent) =>
  Array.from({ length: boxes }, (_, i) => !!s.answers[i]?.trim() || s.files.some(f => f.box === i));

export function detailsText(s: Sent, files: { b: number; n: string; m: string; hash: ActionHash; key: Uint8Array }[]): string | null {
  const a = s.answers.map(x => (x ?? "").trim().slice(0, ANSWER_MAX));
  if (!a.some(Boolean) && !files.length) return null;
  return JSON.stringify({ a, f: files.map(({ hash, key, ...f }) => ({ ...f, h: encodeHashToBase64(hash), k: toB64(key) })) });
}

/** Order details never change, so each one is opened once. */
const seen = new Map<string, Details>();

/** Reads an order's sealed details. Only boxes the order marks as filled in are kept: the
 *  price was checked against those marks, so an unpaid answer can't slip through. */
export async function orderDetails(api: Api, o: Item<Order>): Promise<Details | null> {
  if (!o.value.details) return null;
  const had = seen.get(o.key);
  if (had) return had;
  const text = await api.readDetails(o.hash).catch(() => null);
  if (!text) return null;
  try {
    const j = JSON.parse(text), marked = o.value.answered ?? [];
    const out: Details = {
      answers: marked.map((yes, i) => (yes && typeof j.a?.[i] === "string" ? j.a[i] : "")),
      files: (Array.isArray(j.f) ? j.f : []).filter((f: any) => marked[f?.b] && typeof f.k === "string" && (typeof f.h === "string" || typeof f.w === "string"))
        .map((f: any) => ({ b: f.b, n: String(f.n ?? "file").slice(0, 200), m: String(f.m ?? ""), h: f.h, w: f.w, k: f.k })),
    };
    seen.set(o.key, out);
    return out;
  } catch { return null; }
}
/** One line for lists: "Ayşe · dog.jpg". */
export const detailsLine = (d: Details | null) => (d ? [...d.answers.filter(Boolean), ...d.files.map(f => f.n)].join(" · ") : "");

/** Opens a buyer's file; null while it is still on its way (or no longer kept). */
export async function openOrderFile(api: Api, f: FileRef): Promise<Uint8Array | null> {
  if (f.h) return (await api.openOrderFile(decodeHashFromBase64(f.h), fromB64(f.k)))?.data ?? null;
  const r = await fetch(`${SITE}/api/orderfile/${encodeURIComponent(f.w!)}`);
  if (!r.ok) return null;
  const all = new Uint8Array(await r.arrayBuffer());
  const key = await crypto.subtle.importKey("raw", fromB64(f.k), "AES-GCM", false, ["decrypt"]);
  return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: all.slice(0, 12) }, key, all.slice(12)));
}
