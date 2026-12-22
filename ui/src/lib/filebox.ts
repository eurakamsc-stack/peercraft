// Files a buyer picked for an item in the basket. Too big for localStorage, so they wait in the
// browser's own database until the order is placed or the item is removed.
import type { BuyerFile } from "./orderdetails";

const run = <T>(mode: IDBTransactionMode, act: (s: IDBObjectStore) => IDBRequest<T>) => new Promise<T>((ok, bad) => {
  const open = indexedDB.open("peercraft-files", 1);
  open.onupgradeneeded = () => open.result.createObjectStore("files");
  open.onerror = () => bad(open.error);
  open.onsuccess = () => {
    const db = open.result, r = act(db.transaction("files", mode).objectStore("files"));
    r.onsuccess = () => { ok(r.result); db.close(); };
    r.onerror = () => { bad(r.error); db.close(); };
  };
});

/** Where a waiting file is, kept in the basket line. */
export type Waiting = { id: string; box: number; name: string };
export async function keepFiles(files: BuyerFile[]): Promise<Waiting[]> {
  return Promise.all(files.map(async f => {
    const id = crypto.randomUUID();
    await run("readwrite", s => s.put({ ...f }, id));
    return { id, box: f.box, name: f.name };
  }));
}
/** The files of a basket line; an error when one is gone, so nothing is ordered without it. */
export async function takeFiles(list: Waiting[] = []): Promise<BuyerFile[]> {
  return Promise.all(list.map(async w => {
    const f = await run<BuyerFile | undefined>("readonly", s => s.get(w.id));
    if (!f) throw new Error(`${w.name}: ?`);
    return f;
  }));
}
export function dropFiles(list: Waiting[] = []) {
  for (const w of list) run("readwrite", s => s.delete(w.id)).catch(() => {});
}
