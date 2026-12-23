// Files over 3 MB (the most one entry can hold) for digital listings. The file is cut into
// parts; each part is locked with its own key and shared like a buyer's order file. What the
// listing sells is then a small list of the parts and their keys, which only the seller and,
// through the sealed delivery, each buyer can read.
import { decodeHashFromBase64, encodeHashToBase64, type ActionHash } from "@holochain/client";

export const PART = 2_900_000;
/** Largest file a digital listing can have. */
export const MAX_FILE = 20_000_000;
const MIME = "application/vnd.peercraft.parts+json";
type Info = { mime: string; size: number };
type File = { file_name: string; mime: string; data: Uint8Array };
type Parts = { v: 1; mime: string; size: number; parts: { h: string; k: string }[] };

export type PartStore = {
  put: (data: Uint8Array) => Promise<{ hash: ActionHash; key: Uint8Array }>;
  get: (hash: ActionHash, key: Uint8Array) => Promise<Uint8Array | null>;
};
const b64 = (d: Uint8Array) => btoa(String.fromCharCode(...d));
const bytes = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));

/** The file as it is stored: itself, or the list of its parts. The list's type also tells the real size and type. */
export async function split(f: File, store: PartStore, progress: (part: number, all: number) => void = () => {}): Promise<File> {
  if (f.data.length > MAX_FILE) throw new Error(`${f.file_name}: 20 MB`);
  if (f.data.length <= PART) return f;
  const all = Math.ceil(f.data.length / PART), parts: Parts["parts"] = [];
  for (let i = 0; i < all; i++) {
    progress(i, all);
    const r = await store.put(f.data.slice(i * PART, (i + 1) * PART));
    parts.push({ h: encodeHashToBase64(r.hash), k: b64(new Uint8Array(r.key)) });
  }
  const list: Parts = { v: 1, mime: f.mime, size: f.data.length, parts };
  return { file_name: f.file_name, mime: `${MIME};size=${f.data.length};of=${f.mime}`, data: new TextEncoder().encode(JSON.stringify(list)) };
}
/** What a list says about its file: real type and size. */
export function realInfo<T extends Info>(f: T): T {
  const m = f.mime.startsWith(MIME + ";") && /;size=(\d+);of=(.*)$/.exec(f.mime);
  return m ? { ...f, mime: m[2], size: Number(m[1]) } : f;
}
/** The whole file; an error that says `late` when a part has not reached this computer yet. */
export async function join(f: File, store: PartStore, late: string): Promise<File> {
  if (!f.mime.startsWith(MIME)) return f;
  const list = JSON.parse(new TextDecoder().decode(f.data)) as Parts;
  if (!Array.isArray(list.parts) || !list.parts.length || !(list.size > 0 && list.size <= MAX_FILE)) throw new Error(`${f.file_name}: ?`);
  const data = new Uint8Array(list.size);
  let at = 0;
  for (const p of list.parts) {
    const d = await store.get(decodeHashFromBase64(p.h), bytes(p.k));
    if (!d) throw new Error(late);
    if (at + d.length > data.length) throw new Error(`${f.file_name}: ?`);
    data.set(d, at); at += d.length;
  }
  if (at !== data.length) throw new Error(late);
  return { file_name: f.file_name, mime: list.mime, data };
}
