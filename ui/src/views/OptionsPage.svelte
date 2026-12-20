<script lang="ts">
  // Settings > Options, in tabs: Options, Custom orders, Vacation mode, Download data.
  import type { Api } from "../lib/api";
  import type { NetSettings } from "../lib/settings";
  import { t } from "../lib/i18n";
  import MyShop from "./MyShop.svelte";
  import Settings from "./Settings.svelte";
  import DataDownload from "./DataDownload.svelte";
  import Backup from "./Backup.svelte";

  let { api, net, change, close, saved }: { api: Api; net: NetSettings; change: (n: NetSettings) => void; close: () => void; saved: () => void } = $props();
  const TABS = [["options", "nOptions"], ["custom", "oCustom"], ["vacation", "vacationTitle"], ["data", "oData"]] as const;
  let tab = $state<(typeof TABS)[number][0]>("options");
</script>

<h1>{$t("nOptions")}</h1>
<div class="tabs" role="tablist">
  {#each TABS as [k, l]}<button role="tab" aria-selected={tab === k} class:on={tab === k} onclick={() => (tab = k)}>{$t(l)}</button>{/each}
</div>
<div class="body">
  {#if tab === "options"}<Settings {api} {net} {change} {close} part="options" />
  {:else if tab === "custom"}
    <h2>{$t("oCustom")}</h2>
    <p class="muted">{$t("oCustomP")}</p>
    <div class="soon">{$t("oCustomSoon")}</div>
  {:else if tab === "vacation"}<MyShop {api} mode="edit" part="options" {saved} />
  {:else}
    <h2>{$t("oData")}</h2>
    <DataDownload {api} />
    <h3>{$t("oTakeData")}</h3>
    <Backup {api} />
  {/if}
</div>

<style>
  .tabs { display: flex; gap: 24px; border-bottom: 1px solid var(--line); flex-wrap: wrap; margin-bottom: 20px; }
  .tabs button { all: unset; cursor: pointer; padding: 10px 2px; font-weight: 600; color: var(--soft); border-bottom: 3px solid transparent; }
  .tabs button.on { color: var(--ink); border-color: var(--ink); }
  .tabs button:focus-visible { outline: 3px solid var(--blue); }
  .soon { border: 1px dashed var(--line); border-radius: 12px; padding: 14px 16px; max-width: 760px; }
  h3 { margin-top: 28px; }
</style>
