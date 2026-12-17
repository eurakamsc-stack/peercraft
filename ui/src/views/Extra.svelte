<script lang="ts">
  // Smaller Shop Manager pages: messages, problem reports, marketing, help.
  import type { Api, Item, Product, Report, Store } from "../lib/api";
  import { b64, item, sameHash } from "../lib/api";
  import { t } from "../lib/i18n";

  let { api, page }: { api: Api; page: "msgs" | "reports" | "marketing" | "help" } = $props();

  let store: Item<Store> | null = $state(null);
  let reports: { r: Item<Report>; title: string }[] = $state([]);
  let loaded = $state(false);
  let copied = $state(false);

  async function load() {
    const mine = (await api.allStores()).filter(x => sameHash(x.author, api.me())).sort((a, b) => a.time - b.time);
    store = mine[0] ?? null;
    if (page === "reports") {
      const list = await api.reportsAboutMe().catch(() => [] as Item<Report>[]);
      reports = await Promise.all(list.map(async r => {
        const order = await api.getOrder(r.value.order_hash).catch(() => null);
        const rec = order ? await api.latestProduct(order.value.product_hash).catch(() => null) : null;
        return { r, title: rec ? item<Product>(rec).value.title : "…" };
      }));
    }
    loaded = true;
  }
  $effect(() => { page; loaded = false; load(); });

  let shopUrl = $derived.by(() => { const s = store as Item<Store> | null; return s ? `https://peer-craft.com/shop/#/s/${encodeURIComponent(b64(s.hash))}` : ""; });
  async function copy() { await navigator.clipboard.writeText(shopUrl); copied = true; setTimeout(() => (copied = false), 1500); }
</script>

{#if page === "msgs"}
  <h1>{$t("messages")}</h1>
  <div class="empty">{$t("msgsSoon")}</div>
{:else if page === "reports"}
  <h1>{$t("reportsTitle")}</h1>
  <p class="muted">{$t("reportsHelp")}</p>
  {#if !loaded}<p class="muted">…</p>
  {:else if !reports.length}<div class="empty">✓ {$t("noReports")}</div>
  {:else}
    {#each reports as x (x.r.key)}
      <div class="card">
        <b>⚑ {$t(("r_" + x.r.value.reason) as any)}</b> · {x.title}
        <p>{x.r.value.message}</p>
        <span class="muted small">{new Date(x.r.time).toLocaleString()}</span>
      </div>
    {/each}
  {/if}
{:else if page === "marketing"}
  <h1>{$t("marketing")}</h1>
  {#if store}
    <div class="card">
      <b>{$t("shareShop")}</b>
      <p class="muted">{$t("shareShopP")}</p>
      <div class="row"><code>{shopUrl}</code><button class="ghost" onclick={copy}>{copied ? $t("copied") : $t("copy")}</button></div>
    </div>
  {:else}<div class="empty">{$t("openShopFirst")}</div>{/if}
{:else}
  <h1>{$t("help")}</h1>
  {#each [1, 2, 3, 4] as n}
    <details class="card"><summary><b>{$t(("hq" + n) as any)}</b></summary><p>{$t(("ha" + n) as any)}</p></details>
  {/each}
{/if}

<style>
  .card { border: 1px solid var(--line); border-radius: 14px; padding: 16px 18px; margin-bottom: 12px; }
  .card p { margin: 8px 0; }
  .row { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
  .row code { overflow-wrap: anywhere; }
  summary { cursor: pointer; }
</style>
