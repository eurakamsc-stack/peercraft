<script lang="ts">
  // Full-page preview inside PeerCraft: the real shop page, with unsaved changes.
  import type { Api, Store } from "../lib/api";
  import { t } from "../lib/i18n";
  import type { Look } from "../lib/look";
  import ShopPage from "./ShopPage.svelte";

  let { api, storeId, storeValue = null, look = null, onclose, onsave = null, saving = false, saved = false }: {
    api: Api; storeId: string; storeValue?: Store | null; look?: Look | null;
    onclose: () => void; onsave?: (() => void) | null; saving?: boolean;
    /** Opened from the dashboard or listings: nothing unsaved, nothing to go back to in settings. */
    saved?: boolean;
  } = $props();

  $effect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onclose(); };
    addEventListener("keydown", k); document.body.style.overflow = "hidden";
    return () => { removeEventListener("keydown", k); document.body.style.overflow = ""; };
  });
</script>

<div class="live" role="dialog" aria-modal="true" aria-label={$t("lkLive")}>
  <div class="livebar">
    <span>👁 {saved ? $t("lkLiveSaved") : $t("lkLiveNote")}</span>
    <span class="grow"></span>
    <button class="ghost" onclick={onclose}>{saved ? $t("lkClose") : $t("lkBack")}</button>
    {#if onsave}<button class="btn" onclick={onsave} disabled={saving}>{saving ? $t("saving") : $t("save")}</button>{/if}
  </div>
  <div class="livepage">
    <ShopPage {api} shopKey={storeId} storeOverride={storeValue} lookOverride={look} open={() => {}} back={onclose} />
  </div>
</div>

<style>
  .live { position: fixed; inset: 0; z-index: 1000; background: var(--bg); overflow: auto; }
  .livebar { position: sticky; top: 0; z-index: 5; display: flex; gap: 10px; align-items: center; flex-wrap: wrap; padding: 10px 20px; background: var(--ink); color: var(--bg); }
  .livebar .ghost { color: var(--bg); border-color: var(--bg); background: transparent; }
  .livebar .btn { background: var(--bg); color: var(--ink); }
  .grow { flex: 1; }
  .livepage { max-width: 1280px; margin: 0 auto; padding: 0 24px 40px; }
</style>
