<script lang="ts">
  // Settings > Payments: connect the shop's own Stripe so buyers pay the exact total by card.
  import { untrack } from "svelte";
  import { t } from "../lib/i18n";
  import { stripeConnect, stripeDisconnect, stripeStatus, type StripeStatus } from "../lib/stripeconnect";
  import type { Api } from "../lib/api";
  import { lateRule, makingDays } from "../lib/late";
  import LateRule from "./LateRule.svelte";
  // cardLink: saves (true) or removes (false) the shop's website card link, so buyers see "Card".
  let { api, storeId, hasLink = true, cardLink }: { api?: Api; storeId: string; hasLink?: boolean; cardLink: (on: boolean) => Promise<void> } = $props();
  // The late-order rule must be accepted to connect (Özge, Dec 29): see LateRule.svelte.
  let ticked = $state(false);
  let st = $state<StripeStatus | null>(null);
  let busy = $state(false), opened = $state(false), err = $state(false), ruleErr = $state(false);
  const check = async () => { busy = true; st = await stripeStatus(storeId);
    if (st?.connected && !hasLink) { err = false; try { await cardLink(true); } catch { err = true; } }
    busy = false; };
  $effect(() => { if (storeId) untrack(check); });
  async function connect() {
    busy = true; err = false; ruleErr = false;
    // No connecting unless the rule was really saved on the site.
    const rule = await lateRule(storeId, true, api ? (await makingDays(api).catch(() => ({ days: {} }))).days : undefined);
    if (!rule?.accepted) { ruleErr = true; busy = false; return; }
    opened = await stripeConnect(storeId); err = !opened; busy = false;
  }
  async function stop() {
    if (!confirm($t("scStopAsk"))) return;
    busy = true; if (await stripeDisconnect(storeId)) await cardLink(false).catch(() => {}); await check();
  }
</script>

<div class="sc">
  <b>{$t("scTitle")}</b>
  <p class="muted small">{$t("scHelp")}</p>
  {#if st === null}
    <p class="muted small">…</p>
  {:else if !st.ready}
    <p class="muted small">{$t("scSoon")}</p>
  {:else if st.connected}
    <p class="ok">✓ {$t("scConnected")}</p>
    <LateRule {api} {storeId} connected bind:ticked />
    {#if err}<p class="err small">{$t("scNoCard")} <button class="link" onclick={check} disabled={busy}>{$t("scCheck")}</button></p>{/if}
    <button class="link danger" onclick={stop} disabled={busy}>{$t("scStop")}</button>
  {:else}
    <LateRule {api} {storeId} bind:ticked />
    <div class="row">
      <button class="btn" onclick={connect} disabled={busy || !ticked}>{$t("scConnect")}</button>
      {#if opened}<button class="btn ghost" onclick={check} disabled={busy}>{$t("scCheck")}</button>{/if}
    </div>
    {#if opened}<p class="muted small">{$t("scOpened")}</p>{/if}
    {#if err}<p class="err small">{$t("scErr")}</p>{/if}
    {#if ruleErr}<p class="err small">{$t("lrNotSaved")}</p>{/if}
  {/if}
</div>

<style>
  .sc { border: 1.5px solid var(--line, #ddd); border-radius: 12px; padding: 12px 14px; display: flex; flex-direction: column; gap: 6px; margin: 4px 0 10px; }
  .sc p { margin: 0; }
  .row { display: flex; gap: 8px; flex-wrap: wrap; }
  .ok { color: #1d7a3a; font-weight: 700; }
  .err { color: #b3261e; }
</style>
