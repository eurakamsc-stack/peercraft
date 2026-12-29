<script lang="ts">
  // The late-order rule in Settings > Payments (inside StripeConnect): the seller reads and accepts it.
  // Before connecting Stripe, the tick is needed to connect (`ticked`); after, the same box accepts it.
  import type { Api } from "../lib/api";
  import { lateRule, makingDays } from "../lib/late";
  import { fill, t } from "../lib/i18n";
  let { api, storeId, ticked = $bindable(false), connected = false }: { api?: Api; storeId: string; ticked?: boolean; connected?: boolean } = $props();
  let accepted = $state<boolean | null>(null), busy = $state(false), missing = $state<string[]>([]);
  $effect(() => {
    if (!storeId) return;
    lateRule(storeId).then(r => { accepted = r ? r.accepted : null; if (r?.accepted) ticked = true; });
    if (api) makingDays(api).then(m => (missing = m.missing)).catch(() => {});
  });
  async function accept() {
    busy = true;
    const r = await lateRule(storeId, true, api ? (await makingDays(api)).days : undefined);
    accepted = r ? r.accepted : accepted; if (accepted) ticked = true; busy = false;
  }
</script>

{#if accepted}
  <p class="ok small">✓ {$t("lrOk")}</p>
  {#if missing.length}<p class="muted small">{fill($t("lrMissing"), missing.slice(0, 8).join(", ") + (missing.length > 8 ? "…" : ""))}</p>{/if}
{:else if accepted !== null}
  <div class="lr">
    <b>{$t("lrTitle")}</b>
    <p class="small">{$t("lrText")}</p>
    <label class="small tick"><input type="checkbox" bind:checked={ticked} /> <b>{$t("lrTick")}</b></label>
    {#if connected}<button class="btn go" onclick={accept} disabled={busy || !ticked}>{$t("lrAccept")}</button>{/if}
  </div>
{/if}

<style>
  .lr { display: grid; gap: 6px; border: 1.5px solid var(--accent, #ff5b1f); border-radius: 10px; padding: 10px 12px; }
  .lr p, p { margin: 0; }
  .tick { display: flex; align-items: center; gap: 8px; cursor: pointer; }
  .tick input { width: auto; margin: 0; }
  .go { justify-self: start; }
  .ok { color: #1d7a3a; font-weight: 700; }
</style>
