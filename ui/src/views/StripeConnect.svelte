<script lang="ts">
  // Settings > Payments: connect the shop's own Stripe so buyers pay the exact total by card.
  import { t } from "../lib/i18n";
  import { stripeConnect, stripeDisconnect, stripeStatus, type StripeStatus } from "../lib/stripeconnect";
  let { storeId, hasLink = true }: { storeId: string; hasLink?: boolean } = $props();
  let st = $state<StripeStatus | null>(null);
  let busy = $state(false), opened = $state(false), err = $state(false);
  const check = async () => { busy = true; st = await stripeStatus(storeId); busy = false; };
  $effect(() => { if (storeId) check(); });
  async function connect() {
    busy = true; err = false;
    opened = await stripeConnect(storeId); err = !opened; busy = false;
  }
  async function stop() {
    if (!confirm($t("scStopAsk"))) return;
    busy = true; await stripeDisconnect(storeId); await check();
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
    {#if !hasLink}<p class="err small">{$t("scNeedLink")}</p>{/if}
    <button class="link danger" onclick={stop} disabled={busy}>{$t("scStop")}</button>
  {:else}
    <div class="row">
      <button class="btn" onclick={connect} disabled={busy}>{$t("scConnect")}</button>
      {#if opened}<button class="btn ghost" onclick={check} disabled={busy}>{$t("scCheck")}</button>{/if}
    </div>
    {#if opened}<p class="muted small">{$t("scOpened")}</p>{/if}
    {#if err}<p class="err small">{$t("scErr")}</p>{/if}
  {/if}
</div>

<style>
  .sc { border: 1.5px solid var(--line, #ddd); border-radius: 12px; padding: 12px 14px; display: flex; flex-direction: column; gap: 6px; margin: 4px 0 10px; }
  .sc p { margin: 0; }
  .row { display: flex; gap: 8px; flex-wrap: wrap; }
  .ok { color: #1d7a3a; font-weight: 700; }
  .err { color: #b3261e; }
</style>
