<script lang="ts">
  import type { Api } from "../lib/api";
  import { fetchVault, parts, readKey, restoreWithKey } from "../lib/vault";
  import { canComeBack, comeBack, comeBackFailed, forgetFailed } from "../lib/samekey";
  import type { ShopBackup } from "../lib/backup";
  import { fill, t } from "../lib/i18n";

  // Shown where a seller has no shop yet (a new computer, or the app was installed again):
  // type the recovery key and the shop comes back (lib/vault.ts).
  let { api, done }: { api: Api; done?: () => void } = $props();
  let typed = $state(""), busy = $state(false), msg = $state(""), ok = $state(""), step = $state("");

  // The copy was opened and can bring back the SAME shop: the seller chooses (lib/samekey.ts).
  let copy = $state.raw<{ key: string; b: ShopBackup } | null>(null), sure = $state(false);
  let failed = $state(comeBackFailed());

  async function look() {
    busy = true; msg = ""; ok = ""; copy = null; sure = false;
    failed = false; forgetFailed();
    try {
      const key = await readKey(typed), b = key ? await fetchVault(key) : null;
      if (key && b && typeof b !== "string" && canComeBack(b)) { copy = { key, b }; return; }
      await go(b && typeof b !== "string" ? b : undefined);
    } catch (e: any) { msg = e?.message ?? String(e); }
    finally { busy = false; }
  }
  async function same() {
    if (!copy) return;
    busy = true; msg = ""; step = $t("skBusy");
    const r = await comeBack(copy.key, await parts(copy.key), copy.b).catch(() => "offline" as const);
    if (r === "ok") return; // the app closes and opens again
    busy = false; step = ""; msg = $t(r === "offline" ? "rkOffline" : "skNo");
  }
  async function go(b?: ShopBackup) {
    busy = true; msg = ""; ok = "";
    try {
      const r = await restoreWithKey(api, typed, (n, m) => { step = fill($t("rkBackBusy"), n + 1, m); }, b);
      if (r === "key") msg = $t("rkBadKey");
      else if (r === "none") msg = $t("rkNoCopy");
      else if (r === "bad") msg = $t("rkCantOpen");
      else if (r === "offline") msg = $t("rkOffline");
      else {
        ok = $t("rkBack").replace("{s}", r.shop).replace("{n}", String(r.added));
        if (r.past) ok += " " + fill($t("rkBackPast"), r.past);
        if (r.moveAsked) ok += " " + $t("rkMoveAsked");
        typed = ""; copy = null;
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
    <input class="key" placeholder={$t("rkBackPh")} bind:value={typed} autocomplete="off" spellcheck="false" onkeydown={e => e.key === "Enter" && !busy && look()} />
    <button class="btn" onclick={look} disabled={busy || typed.replace(/[\s-]/g, "").length < 32}>{busy ? "…" : $t("rkBackBtn")}</button>
  </div>
  {#if copy}
    <div class="same">
      <b>{$t("skTitle")}</b>
      <p class="muted small">{$t("skHelp")}</p>
      <label><input type="checkbox" bind:checked={sure} disabled={busy} /> {$t("skGone")}</label>
      <button class="btn" onclick={same} disabled={busy || !sure}>{$t("skBtn")}</button>
      <button class="link" onclick={() => go(copy!.b)} disabled={busy}>{$t("skOther")}</button>
    </div>
  {/if}
  {#if failed}<p class="err small">{$t("skFailed")}</p>{/if}
  {#if step}<p class="muted small">{step}</p>{/if}
  {#if ok}<p class="okm">✓ {ok}</p>{/if}
  {#if msg}<p class="err small">{msg}</p>{/if}
</div>

<style>
  .back { display: grid; gap: 8px; border: 1px solid var(--line, #e6e6e3); border-radius: 14px; padding: 16px; margin-bottom: 16px; }
  .row { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; }
  .key { flex: 1; min-width: 260px; font-family: ui-monospace, Menlo, Consolas, monospace; text-transform: uppercase; }
  .same { display: grid; gap: 10px; justify-items: start; border-top: 1px solid var(--line, #e6e6e3); padding-top: 12px; }
  .same label { display: flex; gap: 10px; align-items: flex-start; font-size: 14px; }
  .link { background: none; border: 0; padding: 0; text-align: left; text-decoration: underline; color: inherit; cursor: pointer; font: inherit; font-size: 14px; }
  .okm { color: var(--ok); font-weight: 600; margin: 0; }
  .small { font-size: 13px; margin: 0; }
</style>
