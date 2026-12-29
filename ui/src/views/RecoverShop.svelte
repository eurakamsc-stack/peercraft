<script lang="ts">
  import type { Api } from "../lib/api";
  import { restoreWithKey } from "../lib/vault";
  import { fill, t } from "../lib/i18n";

  // Shown where a seller has no shop yet (a new computer, or the app was installed again):
  // type the recovery key and the shop comes back (lib/vault.ts).
  let { api, done }: { api: Api; done?: () => void } = $props();
  let typed = $state(""), busy = $state(false), msg = $state(""), ok = $state(""), step = $state("");

  async function go() {
    busy = true; msg = ""; ok = "";
    try {
      const r = await restoreWithKey(api, typed, (n, m) => { step = fill($t("rkBackBusy"), n + 1, m); });
      if (r === "key") msg = $t("rkBadKey");
      else if (r === "none") msg = $t("rkNoCopy");
      else if (r === "bad") msg = $t("rkCantOpen");
      else if (r === "offline") msg = $t("rkOffline");
      else {
        ok = $t("rkBack").replace("{s}", r.shop).replace("{n}", String(r.added));
        if (r.past) ok += " " + fill($t("rkBackPast"), r.past);
        if (r.moveAsked) ok += " " + $t("rkMoveAsked");
        typed = "";
        done?.();
      }
    } catch (e: any) { msg = e?.message ?? String(e); }
    finally { busy = false; step = ""; }
  }
</script>

<div class="back">
  <b>{$t("rkBackTitle")}</b>
  <p class="muted small">{$t("rkBackHelp")} <b>{$t("rkOwnOnly")}</b></p>
  <div class="row">
    <input class="key" placeholder={$t("rkBackPh")} bind:value={typed} autocomplete="off" spellcheck="false" onkeydown={e => e.key === "Enter" && !busy && go()} />
    <button class="btn" onclick={go} disabled={busy || typed.replace(/[\s-]/g, "").length < 32}>{busy ? "…" : $t("rkBackBtn")}</button>
  </div>
  {#if step}<p class="muted small">{step}</p>{/if}
  {#if ok}<p class="okm">✓ {ok}</p>{/if}
  {#if msg}<p class="err small">{msg}</p>{/if}
</div>

<style>
  .back { display: grid; gap: 8px; border: 1px solid var(--line, #e6e6e3); border-radius: 14px; padding: 16px; margin-bottom: 16px; }
  .row { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; }
  .key { flex: 1; min-width: 260px; font-family: ui-monospace, Menlo, Consolas, monospace; text-transform: uppercase; }
  .okm { color: var(--ok); font-weight: 600; margin: 0; }
  .small { font-size: 13px; margin: 0; }
</style>
