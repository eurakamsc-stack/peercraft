<script lang="ts">
  // Settings > Close my shop or remove PeerCraft (lib/away.ts, web/src/away.js).
  // Hides the shop on the website and in other people's apps; nothing is deleted.
  import { SITE as SITE_URL } from "../lib/site";
  import { t } from "../lib/i18n";
  import type { Api } from "../lib/api";
  import { myShop } from "../lib/backup";
  import { closeShop, reopenShop, shopOnSite } from "../lib/away";

  let { api }: { api: Api } = $props();
  let has = $state<boolean | null>(null);
  let sure = $state(false), busy = $state(false), fail = $state(false);
  $effect(() => { myShop(api).then(s => (has = !!s)).catch(() => (has = false)); });

  async function close() {
    busy = true; fail = false;
    fail = !(await closeShop(api));
    busy = false; sure = false;
  }
  async function reopen() {
    busy = true; fail = false;
    fail = !(await reopenShop(api));
    busy = false;
  }
</script>

{#if has}
<div class="panel">
  <h2>{$t("csTitle")}</h2>
  {#if $shopOnSite === "closed"}<p class="warn">{$t("csClosed")}</p>{:else if $shopOnSite === "paused"}<p class="warn">{$t("csPaused")}</p>{:else if $shopOnSite === "open"}<p>✓ {$t("csOpen")}</p>{/if}
  <p class="muted">{$t("csHelp")}</p>
  <p class="muted small">{$t("csOrders")}</p>
  <p class="muted small">{$t("csKeep")}</p>
  <div class="row">
    {#if $shopOnSite === "paused"}
      <a class="ghost" href={SITE_URL + "/contact/"} target="_blank" rel="noopener">{$t("csPausedAsk")}</a>
    {:else if $shopOnSite === "closed"}
      <button class="btn" disabled={busy} onclick={reopen}>{$t("csReopen")}</button>
    {:else if sure}
      <span class="small">{$t("csSure")}</span>
      <button class="btn danger" disabled={busy} onclick={close}>{$t("csYes")}</button>
      <button class="ghost" disabled={busy} onclick={() => (sure = false)}>{$t("back")}</button>
    {:else}
      <button class="ghost" onclick={() => (sure = true)}>{$t("csClose")}</button>
    {/if}
  </div>
  {#if fail}<p class="small warn">{$t("csFail")}</p>{/if}
</div>
{/if}

<style>
  .panel { display: grid; gap: 12px; max-width: none; margin-bottom: 28px; }
  .row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
  .warn { color: var(--bad); font-weight: 600; }
  .danger { background: var(--bad); }
  p { margin: 0; }
</style>
