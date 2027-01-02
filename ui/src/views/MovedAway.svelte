<script lang="ts">
  // This shop was brought to another computer (lib/samekey.ts): it doesn't open here any more, so the
  // two never write at the same time. It can come back here the same way.
  import { comeBack } from "../lib/samekey";
  import { fetchVault, parts, vaultKey } from "../lib/vault";
  import { fill, t } from "../lib/i18n";
  let { at }: { at: number } = $props();
  let sure = $state(false), busy = $state(false), msg = $state("");
  async function go() {
    busy = true; msg = "";
    const key = vaultKey()!, b = await fetchVault(key);
    const r = typeof b === "string" ? (b === "offline" ? "offline" : "no") : await comeBack(key, await parts(key), b);
    if (r === "ok") return; // the app closes and opens again
    msg = $t(r === "offline" ? "rkOffline" : "skFailed");
    busy = false;
  }
</script>

<main>
  <h1>{$t("maTitle")}</h1>
  <p>{fill($t("maText"), new Date(at).toLocaleDateString())}</p>
  <p>{$t("maBack")}</p>
  <label><input type="checkbox" bind:checked={sure} disabled={busy} /> {$t("maClosed")}</label>
  <button class="btn" onclick={go} disabled={!sure || busy}>{$t("maBtn")}</button>
  {#if busy}<p>{$t("skBusy")}</p>{/if}
  {#if msg}<p class="err">{msg}</p>{/if}
</main>

<style>
  main { max-width: 480px; margin: 18vh auto 0; padding: 0 20px; display: grid; gap: 14px; justify-items: start; }
  h1 { font-size: 24px; margin: 0; }
  p { margin: 0; color: var(--soft); }
  label { display: flex; gap: 10px; align-items: flex-start; }
</style>
