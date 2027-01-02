<script lang="ts">
  // Settings > Options, in tabs: Options, Backup, Custom orders, Vacation mode, Download data, Close shop.
  import type { Api } from "../lib/api";
  import type { NetSettings } from "../lib/settings";
  import { t } from "../lib/i18n";
  import MyShop from "./MyShop.svelte";
  import Settings from "./Settings.svelte";
  import DataDownload from "./DataDownload.svelte";
  import Backup from "./Backup.svelte";
  import StoreExtras from "./StoreExtras.svelte";
  import CloseShop from "./CloseShop.svelte";
  import BrowserShop from "./BrowserShop.svelte";
  import { IS_WEB } from "../lib/webseller";

  let { api, net, change, close, saved }: { api: Api; net: NetSettings; change: (n: NetSettings) => void; close: () => void; saved: () => void } = $props();
  const TABS = [["options", "nOptions"], ["backup", "bkTab"], ["custom", "oCustom"], ["vacation", "vacationTitle"], ["data", "oData"], ["close", IS_WEB ? "oAccount" : "oCloseTab"]] as const;
  type Tab = (typeof TABS)[number][0];
  // Other pages can open a tab directly (e.g. the dashboard's backup reminder).
  const asked = sessionStorage.getItem("peercraft.optTab") as Tab | null;
  sessionStorage.removeItem("peercraft.optTab");
  let tab = $state<Tab>(TABS.some(x => x[0] === asked) ? asked! : "options");
</script>

<h1>{$t("nOptions")}</h1>
<div class="tabs" role="tablist">
  {#each TABS as [k, l]}<button role="tab" aria-selected={tab === k} class:on={tab === k} onclick={() => (tab = k)}>{$t(l)}</button>{/each}
</div>
<div class="body">
  {#if tab === "options"}{#if IS_WEB}<BrowserShop {api} part="account" />{/if}<Settings {api} {net} {change} {close} part="options" />
  {:else if tab === "backup"}<Backup {api} done={saved} />
  {:else if tab === "custom"}
    <h2>{$t("oCustom")}</h2>
    <p class="muted">{$t("oCustomP")}</p>
    <StoreExtras {api} part="custom" />
  {:else if tab === "close"}
    {#if IS_WEB}<BrowserShop {api} part="move" />{/if}
    <CloseShop {api} />
  {:else if tab === "vacation"}<MyShop {api} mode="edit" part="options" {saved} />
  {:else}
    <h2>{$t("oData")}</h2>
    <DataDownload {api} />
  {/if}
</div>

<style>
  .tabs { display: flex; gap: 24px; border-bottom: 1px solid var(--line); flex-wrap: wrap; margin-bottom: 20px; }
  .tabs button { all: unset; cursor: pointer; padding: 10px 2px; font-weight: 600; color: var(--soft); border-bottom: 3px solid transparent; }
  .tabs button.on { color: var(--ink); border-color: var(--ink); }
  .tabs button:focus-visible { outline: 3px solid var(--blue); }
</style>
