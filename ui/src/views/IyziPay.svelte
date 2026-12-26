<script lang="ts">
  // Card order on a shop that takes cards through iyzico: the seller pastes the iyzico link made
  // for this order's exact total. It is kept as a note about the order; the buyer's order page shows it.
  import type { Api, Item, Order, Store } from "../lib/api";
  import { b64, item, orderCents, sameHash } from "../lib/api";
  import { fill, t } from "../lib/i18n";
  import { isIyziPayUrl, PAY_LINK_NOTE, readShopMore, withIyzi } from "../lib/iyzico";

  // `orders`: this order and the others of the same basket (the buyer pays them together, with one link).
  let { api, order, orders, shop, title, contact }: { api: Api; order: Item<Order>; orders: Item<Order>[]; shop: Item<Store> | null; title: string; contact: string } = $props();

  let saved = $state("");
  let link = $state("");
  let editing = $state(false);
  let busy = $state(false);
  let msg = $state("");
  const total = $derived(`${(orders.reduce((a, o) => a + orderCents(o.value), 0) / 100).toFixed(2)} ${order.value.currency ?? ""}`.trim());

  $effect(() => {
    const h = order.hash;
    api.notesAbout(h, PAY_LINK_NOTE).then(ns => {
      const mine = ns.find(n => sameHash(n.author, api.me()) && isIyziPayUrl(n.body));
      saved = mine?.body ?? "";
    }).catch(() => {});
  });

  async function save() {
    msg = "";
    const url = link.trim();
    if (!isIyziPayUrl(url)) { msg = $t("iyziPayBad"); return; }
    busy = true;
    try {
      // The website shows links only from the apps the shop names: add this one if it is new (shop moved, say).
      const me = b64(api.me());
      if (shop && sameHash(shop.author, api.me()) && !(readShopMore(shop.value.more).by ?? []).includes(me)) {
        const latest = await api.latestStoreRecord(shop.hash);
        const v = (latest ? item<Store>(latest).value : null) ?? shop.value;
        await api.updateStore(shop.hash, latest?.signed_action.hashed.hash ?? shop.hash, { ...v, more: withIyzi(v.more, true, me) });
      }
      for (const o of orders) await api.addNote(o.hash, PAY_LINK_NOTE, url);
      saved = url; link = ""; editing = false;
    } catch (e: any) { msg = e?.message ?? String(e); }
    busy = false;
  }
  const mailto = $derived(contact && saved ? `mailto:${contact}?subject=${encodeURIComponent(fill($t("iyziMailSubj"), title))}&body=${encodeURIComponent(fill($t("iyziMailBody"), title, total).replace("{l}", saved))}` : "");
</script>

<div class="iyzipay">
  {#if saved && !editing}
    <div class="small ok">✓ {$t("iyziPaySaved")}</div>
    <a class="small" href={saved} target="_blank" rel="noreferrer">{saved}</a>
    <div class="acts">
      {#if mailto}<a class="link" href={mailto}>✉ {$t("iyziPayMail")}</a>{/if}
      <button class="link" onclick={() => (editing = true)}>{$t("iyziPayChange")}</button>
    </div>
  {:else}
    <b class="small">{$t("iyziPayTitle")}</b>
    <div class="muted small">{fill($t("iyziPayHow"), total)}</div>
    <input bind:value={link} placeholder={$t("iyziPayPh")} spellcheck="false" aria-label={$t("iyziPayTitle")} />
    <button class="btn" disabled={busy || !link.trim()} onclick={save}>{$t("iyziPaySave")}</button>
  {/if}
  {#if msg}<div class="small err">{msg}</div>{/if}
</div>

<style>
  .iyzipay { display: grid; gap: 6px; margin: 6px 0; }
  .iyzipay a.small { word-break: break-all; }
  .acts { display: flex; gap: 12px; flex-wrap: wrap; }
</style>
