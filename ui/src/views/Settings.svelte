<script lang="ts">
  import { isAddress } from "../lib/eth";
  import { LANGS, lang, t, type Lang } from "../lib/i18n";
  import LocalNetwork from "./LocalNetwork.svelte";
  import AiAssistants from "./AiAssistants.svelte";
  import Backup from "./Backup.svelte";
  import Schedule from "./Schedule.svelte";
  import ShipProfiles from "./ShipProfiles.svelte";
  import StoreExtras from "./StoreExtras.svelte";
  import OrderMail from "./OrderMail.svelte";
  import CloseShop from "./CloseShop.svelte";
  import BrowserShop from "./BrowserShop.svelte";
  import { IS_WEB } from "../lib/webseller";
  import type { Api } from "../lib/api";
  import { theme, type Theme } from "../lib/theme";
  import { curPref, autoCur, CURRENCIES } from "../lib/fx";
  const themes: [Theme, "themeSystem" | "themeLight" | "themeDark"][] = [["system", "themeSystem"], ["light", "themeLight"], ["dark", "themeDark"]];
  import { MAINNET, SEPOLIA, saveNet, type NetSettings } from "../lib/settings";

  let { api, net, change, close, part = "all" }: { api: Api | null; net: NetSettings; change: (n: NetSettings) => void; close: () => void; part?: "all" | "options" | "shipping" | "ai" } = $props();
  let stab = $state<"profiles" | "schedule">("profiles");
  const has = (x: string) => part === "all" || part === x;
  // svelte-ignore state_referenced_locally
  let n = $state({ ...net });
  function apply(x: NetSettings) { n = { ...x }; }
  function save() { saveNet(n); change({ ...n }); close(); }
</script>

{#if part === "all"}<h1>{$t("settingsNav")}</h1>{:else if part === "shipping"}<h1>{$t("nShipping")}</h1>{:else if part === "ai"}<h1>{$t("aiTitle")}</h1>{/if}
{#if has("options")}
<div class="panel look">
  <h2>{$t("appearance")}</h2>
  <div class="seg" role="radiogroup" aria-label={$t("appearance")}>
    {#each themes as [v, k]}
      <button role="radio" aria-checked={$theme === v} class:on={$theme === v} onclick={() => theme.set(v)}>{$t(k)}</button>
    {/each}
  </div>
  <!-- Language: first taken from the browser (lib/i18n.ts), chosen here; the header has no language menu (Dec 31). -->
  <label class="curpick">{$t("langLabel")}
    <select value={$lang} onchange={e => lang.set((e.target as HTMLSelectElement).value as Lang)}>
      {#each LANGS as [v, name]}<option value={v}>{name}</option>{/each}
    </select>
  </label>
  <label class="curpick">{$t("curLabel")}
    <select bind:value={$curPref}>
      <option value="">{$t("curAuto")}{$autoCur ? ` (${$autoCur})` : ""}</option>
      <option value="shop">{$t("curShop")}</option>
      {#each CURRENCIES as c}<option value={c}>{c}</option>{/each}
    </select>
  </label>
  <p class="muted small">{$t("curHelp")}</p>
</div>
{/if}
{#if has("shipping")}
<div class="tabs" role="tablist">
  <button role="tab" aria-selected={stab === "profiles"} class:on={stab === "profiles"} onclick={() => (stab = "profiles")}>{$t("spTitle")}</button>
  <button role="tab" aria-selected={stab === "schedule"} class:on={stab === "schedule"} onclick={() => (stab = "schedule")}>{$t("schedTitle")}</button>
</div>
{#if stab === "profiles"}{#if api}<ShipProfiles {api} /><StoreExtras {api} part="ship" />{/if}{:else}<Schedule />{/if}
{/if}
{#if has("options")}
{#if api}<OrderMail {api} />{/if}
{#if api && part === "all"}<Backup {api} />{/if}
{#if api && part === "all"}<CloseShop {api} />{/if}
{#if part === "all" && IS_WEB}<BrowserShop {api} />{/if}
{#if !IS_WEB}<LocalNetwork />{/if}
{/if}
{#if has("ai")}<AiAssistants />{/if}
{#if has("options")}
<details class="panel hotd">
  <summary><h2>{$t("hotSettings")}</h2></summary>
  <p class="muted">{$t("netNote")}</p>
  <div class="row">
    <button class="ghost" onclick={() => apply(MAINNET)}>{$t("reset")}</button>
    <button class="ghost" onclick={() => apply(SEPOLIA)}>{$t("testnet")}</button>
  </div>
  <label>{$t("net")}<input bind:value={n.label} /></label>
  <label>Chain ID<input bind:value={n.chainId} /></label>
  <label>{$t("token")}<input bind:value={n.token} placeholder="0x…" spellcheck="false" /></label>
  <label>{$t("rpc")}<input bind:value={n.rpc} spellcheck="false" /></label>
  <div class="row">
    <button class="btn" onclick={save} disabled={!isAddress(n.token) || !n.rpc.startsWith("https://")}>{$t("save")}</button>
    <button class="ghost" onclick={close}>{$t("back")}</button>
  </div>
</details>

{/if}

<style>
  .hotd:not([open]) { gap: 0; } .hotd summary { cursor: pointer; } .hotd summary h2 { display: inline; } .hotd > * + * { margin-top: 12px; }
  .panel { display: grid; gap: 12px; max-width: none; }
  .look { margin-bottom: 28px; }
  .curpick { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-top: 16px; font-weight: 600; }
  .curpick select { font-weight: 400; }
  .seg { display: inline-flex; border: 1px solid var(--line); border-radius: 999px; padding: 4px; gap: 4px; width: fit-content; }
  .seg button { border: 0; background: none; color: var(--ink); font: inherit; font-weight: 600; padding: 8px 18px; border-radius: 999px; cursor: pointer; }
  .seg button.on { background: var(--ink); color: var(--bg); }
  .row { display: flex; gap: 10px; flex-wrap: wrap; }
  .tabs { display: flex; gap: 24px; border-bottom: 1px solid var(--line); flex-wrap: wrap; margin-bottom: 20px; }
  .tabs button { all: unset; cursor: pointer; padding: 10px 2px; font-weight: 600; color: var(--soft); border-bottom: 3px solid transparent; }
  .tabs button.on { color: var(--ink); border-color: var(--ink); }
  .tabs button:focus-visible { outline: 3px solid var(--blue); }
</style>
