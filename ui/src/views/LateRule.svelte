<script lang="ts">
  // The late-order rule in Settings > Payments (inside StripeConnect): the seller reads and accepts it.
  // Before connecting Stripe, the tick is needed to connect (`ticked`); after, the same box accepts it.
  // When the site can't say yet whether the rule is accepted (no connection, or a shop so new that
  // the site doesn't know its key), the seller is told so and it is asked again, by itself and
  // with a button: the Connect button must never stay grey without a reason.
  import { untrack } from "svelte";
  import { decodeHashFromBase64 } from "@holochain/client";
  import type { Api } from "../lib/api";
  import { lateRule, makingDays } from "../lib/late";
  import { registerShop } from "../lib/movekey";
  import { fill, t } from "../lib/i18n";
  let { api, storeId, ticked = $bindable(false), connected = false }: { api?: Api; storeId: string; ticked?: boolean; connected?: boolean } = $props();
  let accepted = $state<boolean | null>(null), busy = $state(false), missing = $state<string[]>([]);
  let failed = $state(false), asking = $state(false), notSaved = $state(false);
  // `run` changes when the shop changes or the box goes away: an answer for an earlier one is dropped.
  let timer: ReturnType<typeof setTimeout> | undefined, tries = 0, run = 0;
  async function ask(byHand = false) {
    if (asking || !storeId) return;
    clearTimeout(timer);
    if (byHand) tries = 0;
    const my = run;
    asking = true;
    try {
      let r = await lateRule(storeId);
      if (!r && api) {
        // A new shop: its key is proven to the site first (lib/movekey.ts), then asked once more.
        const known = await registerShop(api, decodeHashFromBase64(storeId), 1).catch(() => false);
        if (known) r = await lateRule(storeId);
      }
      if (my !== run) return;
      if (r) { accepted = r.accepted; failed = false; if (r.accepted) ticked = true; return; }
      failed = true;
      if (++tries < 20) timer = setTimeout(() => ask(), 30_000);
    } finally { if (my === run) asking = false; }
  }
  $effect(() => {
    if (!storeId) return;
    // Not tracked: asking again must depend on the shop only, not on this box's own state.
    untrack(() => { tries = 0; ask(); });
    if (api) makingDays(api).then(m => (missing = m.missing)).catch(() => {});
    return () => { run++; clearTimeout(timer); asking = false; };
  });
  async function accept() {
    busy = true; notSaved = false;
    const r = await lateRule(storeId, true, api ? (await makingDays(api)).days : undefined);
    accepted = r ? r.accepted : accepted; if (accepted) ticked = true; else notSaved = true; busy = false;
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
    {#if notSaved}<p class="err small">{$t("lrNotSaved")}</p>{/if}
  </div>
{:else if failed}
  <div class="lr">
    <p class="small">{$t("lrCantAsk")}</p>
    <button class="btn ghost go" onclick={() => ask(true)} disabled={asking}>{asking ? "…" : $t("lrAgain")}</button>
  </div>
{:else}
  <p class="muted small">…</p>
{/if}

<style>
  .lr { display: grid; gap: 6px; border: 1.5px solid var(--accent, #ff5b1f); border-radius: 10px; padding: 10px 12px; }
  .lr p, p { margin: 0; }
  .tick { display: flex; align-items: center; gap: 8px; cursor: pointer; }
  .tick input { width: auto; margin: 0; }
  .go { justify-self: start; }
  .ok { color: #1d7a3a; font-weight: 700; }
  .err { color: #b3261e; }
</style>
