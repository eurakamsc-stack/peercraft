<script lang="ts">
  // Live preview of the shop page while the seller fills in the shop form.
  import type { Item, Product } from "../lib/api";
  import { fill, t } from "../lib/i18n";
  import Cover from "./Cover.svelte";
  import { focusOf } from "../lib/more";

  let { s, sections = [], products = [] }: {
    s: { name: string; description: string; logo: string; banner: string; tagline: string; location: string; announcement: string; currency: string; card_link: string; paypal_me: string; pickup: string; wallet_address: string };
    sections?: string[]; products?: Item<Product>[];
  } = $props();

  let ways = $derived([s.card_link.trim() ? $t("mCard") : "", s.paypal_me.trim() ? $t("mPaypal") : "", s.pickup.trim() ? $t("mCash") : "", s.wallet_address.trim() ? $t("mHot") : ""].filter(Boolean));
  function price(p: Product) {
    if (p.price_fiat && s.currency) { try { return Number(p.price_fiat).toLocaleString(undefined, { style: "currency", currency: s.currency }); } catch { return `${p.price_fiat} ${s.currency}`; } }
    return p.price_hot ? `${p.price_hot} HOT` : "";
  }
</script>

<aside class="prev" aria-label={$t("preview")}>
  <p class="lbl">{$t("preview")}</p>
  <div class="frame">
    {#if s.banner}<img class="banner" src={s.banner} alt="" />{:else}<div class="banner empty">{$t("bannerSpot")}</div>{/if}
    <div class="head">
      <div class="logo">{#if s.logo}<img src={s.logo} alt="" />{:else}{(s.name.trim() || "?").charAt(0).toUpperCase()}{/if}</div>
      <div>
        <h3>{s.name.trim() || $t("shopName")}</h3>
        {#if s.tagline.trim()}<p class="tag">{s.tagline}</p>{/if}
        {#if s.location.trim()}<p class="muted">{s.location}</p>{/if}
        <p class="muted small">{fill($t("nItems"), products.length)}</p>
      </div>
    </div>
    {#if s.announcement.trim()}<div class="ann">{s.announcement}</div>{/if}
    <div class="tabs"><b>{$t("items")}</b><span>{$t("aboutTab")}</span><span>{$t("policiesTab")}</span></div>
    {#if sections.length}<div class="secs">{#each sections as sec}<span>{sec}</span>{/each}</div>{/if}
    <div class="grid">
      {#each (products.length ? products.slice(0, 6) : [null, null, null]) as p}
        <div class="card">
          {#if p}<div class="im"><Cover focus={focusOf(p.value)} src={p.value.cover_image} category={p.value.category} title={p.value.title} /></div>
            <span class="title">{p.value.title}</span><span class="price">{price(p.value)}</span>
          {:else}<div class="im ph"></div><span class="bar"></span><span class="bar short"></span>{/if}
        </div>
      {/each}
    </div>
    <div class="about">
      <b>{$t("aboutTab")}</b>
      <p class="pre">{s.description.trim() || "—"}</p>
      {#if ways.length}<p class="small muted">{$t("payTo")}: {ways.join(", ")}{#if s.currency && ways.some(w => w !== $t("mHot"))} ({s.currency}){/if}</p>{/if}
    </div>
  </div>
</aside>

<style>
  .prev { position: sticky; top: 16px; align-self: start; }
  .lbl { font-weight: 700; margin: 0 0 8px; }
  .frame { border: 1px solid var(--line); border-radius: 18px; overflow: hidden; padding: 14px; display: grid; gap: 12px; max-height: calc(var(--fullh, 100vh) - 80px); overflow-y: auto; }
  .banner { width: 100%; aspect-ratio: 4 / 1; object-fit: cover; border-radius: 12px; display: block; }
  .banner.empty { background: var(--card); display: grid; place-items: center; color: var(--soft); font-size: 13px; }
  .head { display: flex; gap: 12px; align-items: center; }
  .logo { width: 64px; height: 64px; flex: none; border-radius: 10px; overflow: hidden; background: var(--card); display: grid; place-items: center; font-size: 28px; font-weight: 700; }
  .logo img { width: 100%; height: 100%; object-fit: cover; }
  h3 { margin: 0; font-size: 22px; overflow-wrap: anywhere; }
  .head p { margin: 1px 0; }
  .tag { font-size: 15px; }
  .ann { background: var(--card); border-radius: 10px; padding: 8px 12px; white-space: pre-wrap; font-size: 14px; }
  .tabs { display: flex; gap: 18px; border-bottom: 1px solid var(--line); padding-bottom: 8px; font-size: 14px; }
  .tabs b { border-bottom: 2px solid var(--ink); padding-bottom: 6px; margin-bottom: -9px; }
  .secs { display: flex; gap: 6px; flex-wrap: wrap; }
  .secs span { background: var(--card); border-radius: 999px; padding: 4px 10px; font-size: 13px; }
  .grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px 10px; }
  .card { display: flex; flex-direction: column; gap: 3px; font-size: 13px; }
  .im { border-radius: 10px; overflow: hidden; background: var(--card); }
  .im.ph { aspect-ratio: 1; }
  .bar { height: 8px; border-radius: 4px; background: var(--card); margin-top: 4px; } .bar.short { width: 50%; }
  .title { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .price { font-weight: 700; }
  .about b { font-size: 14px; }
  .pre { white-space: pre-wrap; margin: 4px 0; font-size: 14px; overflow-wrap: anywhere; }
</style>
