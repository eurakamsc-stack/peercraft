<script lang="ts">
  // Download data: listings and orders as CSV files (open with Excel, Numbers, Google Sheets).
  import type { Api, Item, Order, Product } from "../lib/api";
  import { b64, isHotOrder, isPhysical, item, NO_MARKS, orderFiat, sameHash } from "../lib/api";
  import { photoCount } from "../lib/media";
  import { detailsLine, orderDetails } from "../lib/orderdetails";
  import { t } from "../lib/i18n";

  let { api }: { api: Api } = $props();
  let kind = $state<"items" | "orders">("orders");
  let mon = $state(0);
  let year = $state(new Date().getFullYear());
  let busy = $state("");
  const years = Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - i);
  const q = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;

  function save(name: string, lines: string[]) {
    const url = URL.createObjectURL(new Blob(["\ufeff" + lines.join("\n")], { type: "text/csv" }));
    Object.assign(document.createElement("a"), { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function myProducts(): Promise<Item<Product>[]> {
    const mine = (await api.allStores()).filter(x => sameHash(x.author, api.me())).sort((a, b) => a.time - b.time);
    return mine[0] ? api.productsForStore(mine[0].hash, true) : [];
  }
  async function listings() {
    busy = "l";
    const ps = await myProducts();
    const lines = [["title", "description", "price", "currency", "quantity", "tags", "section", "type", "photos", "id"].join(",")];
    for (const p of ps) { const v = p.value; lines.push([v.title, v.description, v.price_fiat ?? v.price_hot, v.price_fiat ? "" : "HOT", isPhysical(v) ? v.stock ?? "" : "", (v.tags ?? []).join(", "), v.section ?? "", isPhysical(v) ? "physical" : "digital", photoCount(v), b64(p.hash)].map(q).join(",")); }
    save("peercraft-listings.csv", lines); busy = "";
  }
  async function orders() {
    busy = "o";
    const all = (await api.mySales()).filter(o => { const d = new Date(o.time); return d.getFullYear() === year && (!mon || d.getMonth() + 1 === mon); }).sort((a, b) => a.time - b.time);
    const head = kind === "items" ? ["date", "order", "item", "quantity", "options", "personalization", "price", "currency", "discount_code", "ship_to"] : ["date", "order", "payment", "currency", "total", "discount_code", "discount_percent", "discount_amount", "sale_percent", "shipping", "faster_shipping", "gift_wrap", "cancelled", "refunded", "buyer_wallet"];
    const lines = [head.join(",")];
    for (const o of all as Item<Order>[]) {
      const v = o.value, date = new Date(o.time).toISOString().slice(0, 10), id = o.key.slice(-10);
      if (kind === "items") {
        const rec = await api.latestProduct(v.product_hash).catch(() => null);
        lines.push([date, id, rec ? item<Product>(rec).value.title : "", v.quantity || 1, (v.choices ?? []).join(" / "), detailsLine(await orderDetails(api, o)), isHotOrder(v) ? v.price_hot : v.price_fiat, isHotOrder(v) ? "HOT" : v.currency, v.discount_code ?? "", v.ship_to ? $t("dYesBoxed") : ""].map(q).join(","));
      } else {
        const m = await api.orderMarks(o.hash).catch(() => NO_MARKS);
        lines.push([date, id, isHotOrder(v) ? "HOT" : v.method, isHotOrder(v) ? "HOT" : v.currency, isHotOrder(v) ? v.price_hot : orderFiat(v), v.discount_code ?? "", v.discount_percent ?? "", v.discount_amount ?? "", v.sale_percent ?? "", isHotOrder(v) ? v.shipping_hot ?? "" : v.shipping_fiat ?? "", v.ship_upgrade_fiat ?? "", v.gift_wrap_fiat ?? "", m.cancelled ? "yes" : "", m.refunded ? (m.refunded / 100).toFixed(2) : "", v.buyer_wallet].map(q).join(","));
      }
    }
    save(`peercraft-${kind}-${year}${mon ? "-" + String(mon).padStart(2, "0") : ""}.csv`, lines); busy = "";
  }
</script>

<p class="muted">{$t("dIntro")}</p>
<section>
  <h3>{$t("dListings")}</h3>
  <p class="muted">{$t("dListingsP")}</p>
  <button class="ghost" disabled={!!busy} onclick={listings}>{busy === "l" ? "…" : "⬇ " + $t("fCsv")}</button>
</section>
<section>
  <h3>{$t("dOrders")}</h3>
  <p class="muted">{$t("dOrdersP")}</p>
  <div class="row">
    <select bind:value={kind} aria-label={$t("dType")}><option value="items">{$t("dOrderItems")}</option><option value="orders">{$t("dOrdersOpt")}</option></select>
    <select bind:value={mon} aria-label={$t("fMonth")}><option value={0}>{$t("dAllYear")}</option>{#each Array.from({ length: 12 }, (_, i) => i + 1) as m}<option value={m}>{new Date(2024, m - 1, 1).toLocaleDateString(undefined, { month: "long" })}</option>{/each}</select>
    <select bind:value={year} aria-label={$t("fYear")}>{#each years as y}<option value={y}>{y}</option>{/each}</select>
    <button class="btn" disabled={!!busy} onclick={orders}>{busy === "o" ? "…" : $t("fCsv")}</button>
  </div>
</section>

<style>
  section { margin: 20px 0; max-width: 760px; display: grid; gap: 8px; justify-items: start; }
  h3 { margin: 0; }
  p { margin: 0; }
  .row { display: flex; gap: 8px; flex-wrap: wrap; }
  .row select { width: auto; }
</style>
