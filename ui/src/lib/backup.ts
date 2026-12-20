// Shop backup: the shop and every listing (with its video) in one JSON object.
// Used by Settings > Back up your shop, and by the automatic carry-over between big versions.
import { sameHash, type Api, type Item, type Product, type Store } from "./api";

export type ShopBackup = {
  kind: "peercraft-shop-backup"; version: 1; saved: number; store: Store;
  products: (Omit<Product, "store_hash"> & { video?: string })[];
};

export async function myShop(api: Api): Promise<Item<Store> | null> {
  const stores = (await api.allStores()).filter(x => sameHash(x.author, api.me())).sort((a, b) => a.time - b.time);
  const first = stores[0];
  if (!first) return null;
  return (await api.getStore(first.hash)) ?? first;
}

export async function makeBackup(api: Api, withVideos = false): Promise<ShopBackup | null> {
  const store = await myShop(api);
  if (!store) return null;
  const products = await Promise.all((await api.productsForStore(store.hash)).map(async p => {
    const { store_hash, ...rest } = p.value; void store_hash;
    const video = withVideos ? (await api.getVideo(p.hash).catch(() => null)) ?? "" : "";
    return video ? { ...rest, video } : rest;
  }));
  return { kind: "peercraft-shop-backup", version: 1, saved: Date.now(), store: store.value, products };
}

/** Puts a backup into this app: makes the shop if there is none, adds listings not there yet (by title). */
export async function restoreBackup(api: Api, b: ShopBackup): Promise<{ added: number; failed: number }> {
  let store = await myShop(api);
  if (!store) store = await api.createStore({ ...b.store });
  const secs = store.value.sections ?? [];
  const have = new Set((await api.productsForStore(store.hash)).map(p => p.value.title));
  let added = 0, failed = 0;
  for (const p of b.products ?? []) {
    if (have.has(p.title)) continue;
    const { video, ...rest } = p;
    try {
      const made = await api.createProduct({ ...rest, section: secs.includes(rest.section ?? "") ? rest.section : "", store_hash: store.hash } as Product);
      if (video) await api.setVideo(made.hash, video).catch(() => {});
      added++;
    } catch { failed++; }
  }
  return { added, failed };
}

export const isBackup = (b: any): b is ShopBackup => b?.kind === "peercraft-shop-backup" && !!b.store;
