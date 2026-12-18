<script lang="ts">
  import { sameHash, type Api, type Product, type Store } from "../lib/api";
  import { t } from "../lib/i18n";

  // Shop backup: the shop and every listing in one file, kept by the seller.
  // Restoring re-creates them (for example after a new network version). Digital files are not included.
  let { api, done }: { api: Api; done?: () => void } = $props();
  type Backup = { kind: "peercraft-shop-backup"; version: 1; saved: number; store: Store; products: Omit<Product, "store_hash">[] };

  let busy = $state(false);
  let msg = $state("");
  let ok = $state("");

  async function mine() {
    const stores = (await api.allStores()).filter(x => sameHash(x.author, api.me())).sort((a, b) => a.time - b.time);
    const first = stores[0];
    if (!first) return null;
    return (await api.getStore(first.hash)) ?? first;
  }

  async function save() {
    busy = true; msg = ""; ok = "";
    try {
      const store = await mine();
      if (!store) { msg = $t("bkNoShop"); return; }
      const products = (await api.productsForStore(store.hash)).map(p => { const { store_hash, ...rest } = p.value; void store_hash; return rest; });
      const b: Backup = { kind: "peercraft-shop-backup", version: 1, saved: Date.now(), store: store.value, products };
      const url = URL.createObjectURL(new Blob([JSON.stringify(b)], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(store.value.name || "shop").replace(/[^\w-]+/g, "-")}-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      ok = $t("bkSaved").replace("{n}", String(products.length));
    } catch (e: any) { msg = e?.message ?? String(e); }
    finally { busy = false; }
  }

  async function restore(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    (e.target as HTMLInputElement).value = "";
    if (!f) return;
    busy = true; msg = ""; ok = "";
    try {
      const b = JSON.parse(await f.text()) as Backup;
      if (b?.kind !== "peercraft-shop-backup" || !b.store) { msg = $t("bkBadFile"); return; }
      let store = await mine();
      if (!store) store = await api.createStore({ ...b.store });
      const secs = store.value.sections ?? [];
      const have = new Set((await api.productsForStore(store.hash)).map(p => p.value.title));
      let added = 0, failed = 0;
      for (const p of b.products ?? []) {
        if (have.has(p.title)) continue;
        try { await api.createProduct({ ...p, section: secs.includes(p.section ?? "") ? p.section : "", store_hash: store.hash } as Product); added++; } catch { failed++; }
      }
      ok = $t("bkRestored").replace("{n}", String(added)) + (failed ? " " + $t("bkFailed").replace("{n}", String(failed)) : "");
      done?.();
    } catch (e: any) { msg = e?.message ?? String(e); }
    finally { busy = false; }
  }
</script>

<div class="panel bk">
  <h2>{$t("bkTitle")}</h2>
  <p class="muted">{$t("bkHelp")}</p>
  <div class="row">
    <button class="btn" onclick={save} disabled={busy}>{busy ? "…" : $t("bkSave")}</button>
    <label class="ghost file">{$t("bkRestore")}<input type="file" accept=".json,application/json" onchange={restore} disabled={busy} /></label>
  </div>
  {#if ok}<p class="okm">✓ {ok}</p>{/if}
  {#if msg}<p class="err">{msg}</p>{/if}
</div>

<style>
  .bk { display: grid; gap: 12px; max-width: 560px; margin-bottom: 28px; }
  .row { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; }
  .file { display: inline-flex; align-items: center; cursor: pointer; }
  .file input { display: none; }
  .okm { color: var(--ok); font-weight: 600; margin: 0; }
</style>
