<script lang="ts">
  // Checkout choices that change the price (code, faster shipping, gift wrap) and the sums.
  // Used by the listing page and the basket.
  import type { Store } from "../lib/api";
  import { countryName } from "../lib/countries";
  import { fill, t } from "../lib/i18n";

  let { store, q, country, shipped, physical, code = $bindable(""), upgrade = $bindable(""), wrap = $bindable(false) }: {
    store: Store; q: PriceQuote; country: string; shipped: boolean; physical: boolean; code?: string; upgrade?: string; wrap?: boolean;
  } = $props();
  const cur = $derived(store.currency ?? "");
  // The shop's own currency: this is the amount to pay.
  const money = (v: string) => { try { return Number(v).toLocaleString(undefined, { style: "currency", currency: cur }); } catch { return `${v} ${cur}`; } };
  const typed = $derived(PcPrice.codeOf(store, code));
  const fast = $derived(shipped ? PcPrice.upgradesFor(store, country) : []);
  $effect(() => { if (upgrade && !fast.some(u => u.name === upgrade)) upgrade = ""; });
  const codeText = $derived.by(() => {
    if (!typed) return $t("codeUnknown");
    if (q.problem === "early") return fill($t("cdEarly"), new Date(typed.starts).toLocaleDateString());
    if (q.problem === "ended") return $t("cdEnded");
    if (q.problem === "small") return fill($t("cdSmall"), money(typed.min_total));
    if (q.offerWins) return $t("cdOfferWins");
    return typed.amount ? fill($t("cdAmount"), money(typed.amount)) : typed.free_shipping ? $t("cdFreeShip") : fill($t("codeApplied"), typed.percent);
  });
</script>

{#if store.discounts?.length || store.offers?.length}
  <label>{$t("discountCode")}<input bind:value={code} maxlength="20" spellcheck="false" style="text-transform:uppercase" /></label>
  {#if code.trim()}<p class="small" class:ok={!!q.code} class:err={!q.code && !q.offerWins}>{codeText}</p>{/if}
{/if}
{#if fast.length}
  <label>{$t("suSpeed")}<select bind:value={upgrade}>
    <option value="">{$t("suStandard")}</option>
    {#each fast as u}<option value={u.name}>{u.name} (+{money(u.price)})</option>{/each}
  </select></label>
{/if}
{#if store.gift_wrap_price && physical}
  <label class="check"><input type="checkbox" bind:checked={wrap} /> 🎀 {Number(store.gift_wrap_price) ? fill($t("gwAsk"), money(store.gift_wrap_price)) : $t("gwAskFree")}</label>
{/if}
{#if q.bundle}<p class="small ok">✓ {fill($t("bundleApplied"), q.bundle)}</p>{/if}
{#if store.sale_countries?.length && !q.sale && PcPrice.saleAt({ ...store, sale_countries: [] }, "")}
  <p class="small muted">{fill($t("saleOnly"), PcPrice.saleAt({ ...store, sale_countries: [] }, ""), store.sale_countries.map(countryName).join(", "))}</p>
{/if}
<div class="sums">
  <div><span>{$t("itemsTotal")}</span><span>{money(q.items)}</span></div>
  {#if Number(q.off)}<div class="ok"><span>{$t("pDiscount")}</span><span>−{money(q.off)}</span></div>{/if}
  {#if shipped}<div><span>{$t("shippingCost")}</span><span>{country ? (Number(q.shipping) ? money(q.shipping) : $t("freeShipping")) : "…"}</span></div>{/if}
  {#if Number(q.upgrade)}<div><span>{upgrade}</span><span>{money(q.upgrade)}</span></div>{/if}
  {#if q.wrapped}<div><span>🎀 {$t("gwT")}</span><span>{Number(q.wrap) ? money(q.wrap) : $t("freeW")}</span></div>{/if}
  <div class="tot"><span>{$t("total")}</span><b>{money(q.total)}</b></div>
</div>
{#if shipped && Number(q.toFreeShipping)}<p class="small muted">🚚 {fill($t("fsMore"), money(q.toFreeShipping))}</p>{/if}
{#if q.belowMin}<p class="small err">{fill($t("minOrderNeed"), money(store.min_order ?? ""))}</p>{/if}

<style>
  p { margin: 0; }
  .check { display: flex; gap: 8px; align-items: center; }
  .check input { width: auto; margin: 0; }
  .sums { display: grid; gap: 6px; }
  .sums div { display: flex; justify-content: space-between; gap: 14px; }
  .tot { font-size: 18px; border-top: 1px solid var(--line); padding-top: 8px; }
</style>
