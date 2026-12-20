<script lang="ts">
  import type { Api } from "../lib/api";
  import { isBackup, makeBackup, restoreBackup } from "../lib/backup";
  import { t } from "../lib/i18n";

  // Shop backup: the shop and every listing in one file, kept by the seller.
  // Restoring re-creates them (for example after a new network version). Digital files are not included.
  let { api, done }: { api: Api; done?: () => void } = $props();
  let busy = $state(false);
  let msg = $state("");
  let ok = $state("");

  async function save() {
    busy = true; msg = ""; ok = "";
    try {
      const b = await makeBackup(api);
      if (!b) { msg = $t("bkNoShop"); return; }
      const url = URL.createObjectURL(new Blob([JSON.stringify(b)], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(b.store.name || "shop").replace(/[^\w-]+/g, "-")}-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      ok = $t("bkSaved").replace("{n}", String(b.products.length));
    } catch (e: any) { msg = e?.message ?? String(e); }
    finally { busy = false; }
  }

  async function restore(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    (e.target as HTMLInputElement).value = "";
    if (!f) return;
    busy = true; msg = ""; ok = "";
    try {
      const b = JSON.parse(await f.text());
      if (!isBackup(b)) { msg = $t("bkBadFile"); return; }
      const { added, failed } = await restoreBackup(api, b);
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
