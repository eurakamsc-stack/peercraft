<script lang="ts">
  import type { Api, Item, Order, Product, Store } from "../lib/api";
  import { item, sameHash, isPhysical } from "../lib/api";
  import { checkPayment, orderTotal } from "../lib/eth";
  import { short } from "../lib/files";
  import { t } from "../lib/i18n";
  import type { NetSettings } from "../lib/settings";

  let { api, net }: { api: Api; net: NetSettings } = $props();

  type Row = {
    order: Item<Order>; title: string; delivered: boolean; status: string; busy: boolean;
    physical: boolean; paid: boolean; address: string; carrier: string; tracking: string; note: string;
  };
  let rows: Row[] = $state([]);
  let loaded = $state(false);
  let wallet = $state("");
  let auto = $state((() => { try { return localStorage.getItem("peercraft.auto") !== "0"; } catch { return true; } })());
  $effect(() => { try { localStorage.setItem("peercraft.auto", auto ? "1" : "0"); } catch {} });

  async function load() {
    const stores = (await api.allStores()).filter((s: Item<Store>) => sameHash(s.author, api.me()));
    wallet = stores[0]?.value.wallet_address ?? "";
    const sales = (await api.mySales()).sort((a, b) => b.time - a.time);
    const prev = Object.fromEntries(rows.map(r => [r.order.key, r]));
    rows = await Promise.all(sales.map(async order => {
      const rec = await api.latestProduct(order.value.product_hash).catch(() => null);
      const product = rec ? item<Product>(rec).value : null;
      const old = prev[order.key];
      return {
        order,
        title: product?.title ?? "…",
        delivered: await api.isDelivered(order.hash).catch(() => false),
        status: old?.status ?? "",
        busy: false,
        physical: isPhysical(product) || !!order.value.ship_to,
        paid: old?.paid ?? false,
        address: old?.address ?? "",
        carrier: old?.carrier ?? "",
        tracking: old?.tracking ?? "",
        note: old?.note ?? "",
      };
    }));
    loaded = true;
    if (auto) for (const r of rows) if (!r.delivered && !r.paid) await verify(r);
  }

  /** The same transaction may only pay for one order. */
  function firstUse(r: Row) {
    const tx = r.order.value.tx_hash.toLowerCase();
    const same = rows.filter(x => x.order.value.tx_hash.toLowerCase() === tx).sort((a, b) => a.order.time - b.order.time);
    return same[0].order.key === r.order.key;
  }

  async function verify(r: Row) {
    if (r.busy || r.delivered || r.paid || !wallet) return;
    if (!firstUse(r)) { r.status = $t("dupTx"); return; }
    r.busy = true;
    try {
      const o = r.order.value;
      const due = r.physical ? orderTotal(o.price_hot, o.quantity ?? 1, o.shipping_hot ?? "") : o.price_hot;
      const res = await checkPayment(net, o.tx_hash, o.buyer_wallet, wallet, due);
      if (res.ok && r.physical) {
        r.paid = true;
        r.status = "";
        r.address = (await api.readShipTo(r.order.hash).catch(() => null)) ?? "";
      } else if (res.ok) {
        await api.deliver(r.order.hash);
        r.delivered = true;
        r.status = "";
      } else r.status = res.pending ? $t("pending") : res.reason;
    } catch (e: any) { r.status = e?.message ?? String(e); }
    r.busy = false;
  }

  async function ship(r: Row) {
    if (r.busy) return;
    if (!r.carrier.trim() && !r.tracking.trim()) { r.status = $t("carrier"); return; }
    r.busy = true;
    try {
      await api.shipOrder(r.order.hash, { carrier: r.carrier.trim(), tracking: r.tracking.trim(), note: r.note.trim() });
      r.delivered = true;
      r.status = "";
    } catch (e: any) { r.status = e?.message ?? String(e); }
    r.busy = false;
  }

  load();
  const timer = setInterval(load, 30000);
  $effect(() => () => clearInterval(timer));
</script>

<h1>{$t("sales")}</h1>
<label class="check"><input type="checkbox" bind:checked={auto} /> {$t("autoDeliver")}</label>
{#if !loaded}<p class="muted">…</p>
{:else if !wallet}<div class="empty">{$t("needShop")}</div>
{:else if !rows.length}<div class="empty">{$t("noSales")}</div>
{:else}
  <div class="scroll"><table>
    <thead><tr><th>{$t("title")}</th><th>HOT</th><th>{$t("buyer")}</th><th>Tx</th><th></th></tr></thead>
    <tbody>
      {#each rows as r (r.order.key)}
        <tr>
          <td>{r.title}<div class="muted small">{new Date(r.order.time).toLocaleString()}</div></td>
          <td>{r.physical ? orderTotal(r.order.value.price_hot, r.order.value.quantity ?? 1, r.order.value.shipping_hot ?? "") : r.order.value.price_hot}
            {#if r.physical}<div class="muted small">× {r.order.value.quantity ?? 1}</div>{/if}</td>
          <td><code>{short(r.order.value.buyer_wallet)}</code></td>
          <td><a href={net.explorer + r.order.value.tx_hash} target="_blank" rel="noreferrer"><code>{short(r.order.value.tx_hash)}</code></a></td>
          <td>
            {#if r.delivered}<span class="ok">✓ {r.physical ? $t("shipped") : $t("delivered")}</span>
            {:else if r.paid}
              <div class="ship">
                <span class="ok">✓ {$t("paidShip")}</span>
                <div class="small"><b>{$t("shipTo")}</b><pre>{r.address || "…"}</pre></div>
                <input placeholder={$t("carrier")} bind:value={r.carrier} maxlength="100" />
                <input placeholder={$t("tracking")} bind:value={r.tracking} maxlength="200" />
                <input placeholder={$t("note")} bind:value={r.note} maxlength="1000" />
                <button class="btn" disabled={r.busy} onclick={() => ship(r)}>{$t("markShipped")}</button>
                {#if r.status}<div class="small err">{r.status}</div>{/if}
              </div>
            {:else}<button class="ghost" disabled={r.busy} onclick={() => verify(r)}>{$t("check")}</button>
              {#if r.status}<div class="small err">{r.status}</div>{/if}{/if}
          </td>
        </tr>
      {/each}
    </tbody>
  </table></div>
{/if}

<style>
  .check { display: flex; gap: 8px; align-items: center; margin-bottom: 16px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { text-align: left; padding: 10px 8px; border-bottom: 1px solid var(--line); vertical-align: top; }
  .ok { color: #2f7d5b; font-weight: 600; white-space: nowrap; }
  .scroll { overflow-x: auto; }
  .ship { display: grid; gap: 6px; min-width: 220px; }
  .ship pre { margin: 4px 0 0; white-space: pre-wrap; font: inherit; }
</style>
