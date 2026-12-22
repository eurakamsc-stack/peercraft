// Runs requests from the seller's own AI app (through the desktop shell, see
// desktop/pc-ai.ts and mcp/server.mjs) with this app's normal calls.
// Only shop + listing tools: no orders, messages, money or deleting.
import { b64, CATEGORIES, plain, sameHash, type Api, type Item, type Product, type Store } from "./api";
import { imageToDataUrl } from "./files";
import { MAX_PHOTOS, photoCount, placePhotos } from "./media";

type Req = { id: string; tool: string; args: any };
export type AiBridge = {
  info: () => Promise<{ enabled: boolean; token: string; port: number; running: boolean }>;
  set: (on: boolean) => Promise<boolean>;
  newToken: () => Promise<string>;
  listen: (cb: (r: Req) => void) => void;
  respond: (id: string, ok: boolean, data: unknown) => void;
};
export const aiBridge = (): AiBridge | undefined => (globalThis as any).__PEERCRAFT_AI__;

const MAX_TAGS = 13;
const str = (v: unknown, max = 5000) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const money = (v: unknown) => {
  const s = String(v ?? "").trim().replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) throw new Error(`Price must be a number like 24.50 (got "${v}")`);
  return s;
};
const tagsOf = (v: unknown) =>
  (Array.isArray(v) ? v : typeof v === "string" ? v.split(",") : []).map(x => String(x).trim().toLowerCase()).filter(Boolean).slice(0, MAX_TAGS);

async function photo(src: unknown): Promise<string> {
  const s = String(src ?? "");
  if (!s.startsWith("data:image/")) throw new Error("Photos must be images.");
  // Decode by hand: the app's content rules may not allow fetch() of data: links.
  const [head, data] = s.split(",", 2);
  const type = head.slice(5).split(";")[0];
  const bin = atob(data ?? "");
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return imageToDataUrl(new File([bytes], "photo", { type }));
}

async function myShop(api: Api): Promise<Item<Store>> {
  const all = await api.allStores();
  const mine = all.filter(x => sameHash(x.author, api.me())).sort((a, b) => a.time - b.time)[0];
  if (!mine) throw new Error("Open your shop in PeerCraft first (Edit shop), then try again.");
  return (await api.getStore(mine.hash)) ?? mine;
}

function summary(p: Item<Product>) {
  const v = p.value;
  return {
    id: b64(p.hash), title: v.title, price: v.price_fiat || "", kind: v.kind || "digital", category: v.category,
    quantity: v.stock ?? null, tags: v.tags ?? [], section: v.section ?? "", photos: photoCount(v),
    description: v.description.length > 300 ? v.description.slice(0, 300) + "…" : v.description,
  };
}

async function run(api: Api, tool: string, a: any): Promise<unknown> {
  const shop = await myShop(api);
  const listings = async () => (await api.productsForStore(shop.hash)).filter(p => sameHash(p.author, api.me()));
  const find = async (id: unknown) => {
    const p = (await listings()).find(x => b64(x.hash) === String(id));
    if (!p) throw new Error(`No listing with id ${id} in your shop. Use list_listings to see the ids.`);
    return p;
  };

  if (tool === "shop_info") {
    const s = shop.value;
    return { name: s.name, currency: s.currency || "USD", sections: s.sections ?? [], categories: CATEGORIES, listings: (await listings()).length,
      note: "Prices are in the shop currency. Digital items need their file added in the app before buyers can get them." };
  }
  if (tool === "list_listings") {
    const q = str(a?.search, 200).toLowerCase();
    return (await listings()).filter(p => !q || (p.value.title + " " + (p.value.tags ?? []).join(" ")).toLowerCase().includes(q)).map(summary);
  }
  if (tool === "get_listing") {
    const p = await find(a?.id);
    return { ...summary(p), description: p.value.description, shipping_price: p.value.shipping_fiat ?? "", processing_days: p.value.processing_days ?? 0, ships_to: p.value.ships_to ?? [] };
  }
  if (tool === "create_listing") {
    const title = str(a?.title, 140);
    if (!title) throw new Error("A title is needed.");
    const kind = a?.kind === "digital" ? "digital" : "physical";
    const category = (CATEGORIES as readonly string[]).includes(a?.category) ? a.category : kind === "physical" ? "other" : "art";
    const pics: string[] = [];
    for (const x of (Array.isArray(a?.photos) ? a.photos : []).slice(0, MAX_PHOTOS)) pics.push(await photo(x));
    const sections = shop.value.sections ?? [];
    const p: Product = {
      store_hash: shop.hash, title, description: str(a?.description), price_hot: "", price_fiat: money(a?.price), category,
      ...(await placePhotos(api, pics)), tags: tagsOf(a?.tags), section: sections.includes(a?.section) ? a.section : "",
      ...(kind === "physical"
        ? { kind, stock: a?.quantity == null ? 1 : Math.max(0, Math.floor(Number(a.quantity) || 0)), ships_to: Array.isArray(a?.ships_to) ? a.ships_to.map(String).slice(0, 50) : [],
            processing_days: Math.min(90, Math.max(0, Math.floor(Number(a?.processing_days) || 3))), shipping_fiat: a?.shipping_price != null ? money(a.shipping_price) : "0", shipping_hot: "" }
        : { kind, stock: null, ships_to: [], processing_days: 0, shipping_fiat: "", shipping_hot: "" }),
    };
    const made = await api.createProduct(p);
    return { created: summary(made), ...(kind === "digital" ? { todo: "Add the digital file to this listing in the PeerCraft app." } : {}) };
  }
  if (tool === "update_listing") {
    const p = await find(a?.id);
    const v: Product = plain(p.value);
    if (a?.title != null) v.title = str(a.title, 140) || v.title;
    if (a?.description != null) v.description = str(a.description);
    if (a?.price != null) v.price_fiat = money(a.price);
    if (a?.quantity != null && v.kind === "physical") v.stock = Math.max(0, Math.floor(Number(a.quantity) || 0));
    if (a?.tags != null) v.tags = tagsOf(a.tags);
    if (a?.category != null && (CATEGORIES as readonly string[]).includes(a.category)) v.category = a.category;
    if (a?.section != null) v.section = (shop.value.sections ?? []).includes(a.section) ? a.section : "";
    if (a?.shipping_price != null && v.kind === "physical") v.shipping_fiat = money(a.shipping_price);
    if (a?.processing_days != null && v.kind === "physical") v.processing_days = Math.min(90, Math.max(0, Math.floor(Number(a.processing_days) || 0)));
    if (Array.isArray(a?.photos) && a.photos.length) {
      const pics: string[] = [];
      for (const x of a.photos.slice(0, MAX_PHOTOS)) pics.push(await photo(x));
      Object.assign(v, await placePhotos(api, pics));
    }
    const latest = await api.latestProduct(p.hash);
    await api.updateProduct(p.hash, latest?.signed_action.hashed.hash ?? p.hash, v);
    return { updated: summary({ ...p, value: v }) };
  }
  throw new Error(`Unknown tool ${tool}`);
}

/** Start answering AI requests (desktop app only). Call again with a new api to replace it. */
export function startAiBridge(api: Api, changed: () => void = () => {}) {
  const b = aiBridge();
  if (!b) return;
  b.listen(async req => {
    try {
      const out = await run(api, req.tool, req.args ?? {});
      b.respond(req.id, true, JSON.parse(JSON.stringify(out)));
      if (req.tool === "create_listing" || req.tool === "update_listing") changed();
    } catch (e: any) {
      b.respond(req.id, false, e?.message ?? String(e));
    }
  });
}
