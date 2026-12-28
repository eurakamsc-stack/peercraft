<script lang="ts">
  // Settings > Payments: sell gift cards for this shop on peer-craft.com (web/src/giftcard.js).
  // The money goes to the shop's own Stripe when a card is bought; PeerCraft keeps only the balance.
  import { untrack } from "svelte";
  import { fill, t } from "../lib/i18n";
  import { emptyLook, loadLook, saveLook } from "../lib/look";
  import { stripeStatus } from "../lib/stripeconnect";
  import { giftCards, type SoldCard } from "../lib/giftcards";

  let { storeId, currency }: { storeId: string; currency: string } = $props();
  let connected = $state<boolean | null>(null);
  let on = $state(false), amounts = $state(""), busy = $state(false), msg = $state(""), ok = $state("");
  let cards = $state<SoldCard[] | null>(null);

  async function load() {
    const [st, look] = await Promise.all([stripeStatus(storeId), loadLook(storeId, true)]);
    connected = !!st?.connected;
    on = !!look?.gift?.on;
    amounts = (look?.gift?.amounts ?? [2500, 5000, 10000]).map(c => String(c / 100)).join(", ");
    if (connected) cards = await giftCards(storeId);
  }
  $effect(() => { if (storeId) untrack(load); });

  const parse = (v: string) => v.split(/[,;\s]+/).filter(Boolean).map(x => Number(x.replace(",", ".")));
  async function save() {
    msg = ""; ok = "";
    const list = [...new Set(parse(amounts))];
    if (on && (!list.length || list.length > 6 || list.some(n => !Number.isInteger(n) || n < 5 || n > 500))) { msg = $t("gcBad"); return; }
    busy = true;
    try {
      const cur = (await loadLook(storeId, true)) ?? emptyLook();
      await saveLook(storeId, { ...cur, gift: { on, amounts: list.filter(n => Number.isInteger(n) && n >= 5 && n <= 500).sort((a, b) => a - b).slice(0, 6).map(n => n * 100) } });
      ok = on ? $t("gcSaved") : "";
    } catch (e: any) { msg = e?.message ?? String(e); }
    busy = false;
  }
  const money = (c: number, cur: string) => { try { return (c / 100).toLocaleString(undefined, { style: "currency", currency: cur }); } catch { return `${(c / 100).toFixed(2)} ${cur}`; } };
</script>

<div class="gc">
  <b>🎁 {$t("gcT")}</b>
  <p class="muted small">{$t("gcP")}</p>
  {#if connected === null}<p class="muted small">…</p>
  {:else if !connected}<p class="muted small">{$t("gcNeedStripe")}</p>
  {:else}
    <label class="inl"><input type="checkbox" bind:checked={on} /> {$t("gcOn")}</label>
    {#if on}<label>{$t("gcAmounts")} ({currency})<input bind:value={amounts} placeholder={$t("gcAmountsPh")} inputmode="decimal" /></label>
      <p class="muted small">{$t("gcRules")}</p>{/if}
    <div><button class="btn" onclick={save} disabled={busy}>{$t("save")}</button></div>
    {#if ok}<p class="okm small">✓ {ok}</p>{/if}
    {#if msg}<p class="err small">{msg}</p>{/if}
    <details class="small"><summary>{$t("gcSold")}{cards?.length ? ` (${cards.length})` : ""}</summary>
      {#if !cards?.length}<p class="muted">{$t("gcNoneSold")}</p>
      {:else}<ul>{#each cards as c}<li>{new Date(c.at).toLocaleDateString()} · {fill($t("gcOf"), money(c.amount, c.cur))} ····{c.tail} · {c.balance ? fill($t("gcLeft"), money(c.balance, c.cur)) : $t("gcUsed")}</li>{/each}</ul>{/if}
    </details>
  {/if}
</div>

<style>
  .gc { border: 1.5px solid var(--line, #ddd); border-radius: 12px; padding: 12px 14px; display: flex; flex-direction: column; gap: 6px; margin: 4px 0 10px; }
  .gc p { margin: 0; }
  .inl { display: flex; gap: 8px; align-items: center; } .inl input { width: auto; }
  .okm { color: #1d7a3a; }
  .err { color: #b3261e; }
  ul { margin: 6px 0 0; padding-left: 18px; }
</style>
