<script lang="ts">
  import { isAddress } from "../lib/eth";
  import { t } from "../lib/i18n";
  import LocalNetwork from "./LocalNetwork.svelte";
  import { MAINNET, SEPOLIA, saveNet, type NetSettings } from "../lib/settings";

  let { net, change, close }: { net: NetSettings; change: (n: NetSettings) => void; close: () => void } = $props();
  // svelte-ignore state_referenced_locally
  let n = $state({ ...net });
  function apply(x: NetSettings) { n = { ...x }; }
  function save() { saveNet(n); change({ ...n }); close(); }
</script>

<h1>{$t("settingsNav")}</h1>
<LocalNetwork />
<div class="panel">
  <h2>{$t("hotSettings")}</h2>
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
</div>

<style>
  .panel { display: grid; gap: 12px; max-width: 560px; }
  .row { display: flex; gap: 10px; flex-wrap: wrap; }
</style>
