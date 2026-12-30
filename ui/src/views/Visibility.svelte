<script lang="ts">
  import { SITE as SITE_URL } from "../lib/site";
  // Search visibility: what may make the shop harder to find, grouped like a checklist:
  // service (shipping on time), listings (photos, tags, text), shop info. All read from the seller's own data.
  import type { Api, Item, Product, Store } from "../lib/api";
  import { isPhysical, item, sameHash, shipByDate } from "../lib/api";
  import { fill, t } from "../lib/i18n";

  let { api, go }: { api: Api; go: (v: "shop" | "sales" | "set-shop" | "set-info" | "set-policies") => void } = $props();
  let store = $state<Item<Store> | null>(null);
  let products: Item<Product>[] = $state([]);
  let late = $state(0);
  let loaded = $state(false);
  let openIssue = $state("");

  async function load() {
    const mine = (await api.allStores()).filter(x => sameHash(x.author, api.me())).sort((a, b) => a.time - b.time);
    store = mine[0] ?? null;
    if (store) { store = (await api.getStore(store.hash)) ?? store; products = await api.productsForStore(store.hash); }
    const end = new Date(); end.setHours(0, 0, 0, 0);
    for (const o of await api.mySales().catch(() => [])) {
      if (!o.value.ship_to) continue;
      if (await api.isDelivered(o.hash).catch(() => false)) continue;
      const rec = await api.latestProduct(o.value.product_hash).catch(() => null);
      const days = rec ? item<Product>(rec).value.processing_days ?? 3 : 3;
      if (shipByDate(o.time, days) < end.getTime()) late++;
    }
    loaded = true;
  }
  load();

  type Issue = { id: string; h: string; p: string; list: string[]; to: "shop" | "sales" | "set-shop" | "set-info" | "set-policies" };
  let listingIssues = $derived.by(() => {
    const by = (f: (v: Product) => boolean) => products.filter(x => f(x.value)).map(x => x.value.title);
    const out: Issue[] = [
      { id: "photo0", h: $t("vNoPhoto"), p: $t("vNoPhotoP"), list: by(v => !v.cover_image), to: "shop" },
      { id: "photo1", h: $t("vPhotos"), p: $t("vPhotosP"), list: by(v => !!v.cover_image && (v.images?.length ?? 0) < 1), to: "shop" },
      { id: "tags", h: $t("vTags"), p: $t("vTagsP"), list: by(v => (v.tags?.length ?? 0) < 5), to: "shop" },
      { id: "desc", h: $t("vDesc"), p: $t("vDescP"), list: by(v => (v.description ?? "").trim().length < 160), to: "shop" },
      { id: "title", h: $t("vTitle"), p: $t("vTitleP"), list: by(v => (v.title ?? "").trim().length < 25), to: "shop" },
      { id: "stock", h: $t("vStock"), p: $t("vStockP"), list: by(v => isPhysical(v) && v.stock === 0), to: "shop" },
    ];
    return out.filter(x => x.list.length);
  });
  let shopIssues = $derived.by(() => {
    const s = store?.value, out: Issue[] = [];
    if (!s) return out;
    const miss = [!s.logo && $t("qLogo"), !s.banner && $t("qBanner"), !s.tagline && $t("qTagline"), (s.description ?? "").trim().length < 100 && $t("qAbout"), !s.location && $t("qLocation")].filter(Boolean) as string[];
    if (miss.length) out.push({ id: "shop", h: $t("vShop"), p: $t("vShopP"), list: miss, to: "set-shop" });
    if (!s.policies) out.push({ id: "pol", h: $t("vPolicies"), p: $t("vPoliciesP"), list: [], to: "set-policies" });
    return out;
  });
  let count = $derived(listingIssues.length + shopIssues.length + (late ? 1 : 0));
  let good = $derived([
    !late && $t("vGoodShip"),
    !listingIssues.length && $t("vGoodListings"),
    !shopIssues.length && $t("vGoodShop"),
  ].filter(Boolean) as string[]);
</script>

<h1>{$t("nVisibility")}</h1>
{#if !loaded}<p class="muted">…</p>
{:else if !store}<div class="empty">{$t("openShopFirst")}</div>
{:else}
  <h2 class="lead">{count ? fill($t("visBanner"), count) : $t("vAllGood")}</h2>
  <p class="muted">{$t("vIntro")}</p>

  {#if late}
    <section>
      <h3>{$t("vService")}</h3>
      <p class="muted">{$t("vServiceP")}</p>
      <div class="issue"><div><b>{$t("vShipOnTime")}</b><p>{fill($t("vShipOnTimeP"), late)}</p></div><button class="ghost" onclick={() => go("sales")}>{$t("vSeeOrders")}</button></div>
    </section>
  {/if}

  {#if listingIssues.length}
    <section>
      <h3>{$t("vListings")}</h3>
      <p class="muted">{$t("vListingsP")}</p>
      {#each listingIssues as x (x.id)}
        <div class="issue">
          <div><b>{x.h}</b><p>{fill(x.p, x.list.length)}</p>
            {#if openIssue === x.id}<ul>{#each x.list.slice(0, 40) as title}<li>{title}</li>{/each}</ul>{/if}</div>
          <div class="btns">
            <button class="link" aria-expanded={openIssue === x.id} onclick={() => (openIssue = openIssue === x.id ? "" : x.id)}>{openIssue === x.id ? $t("showLess") : fill($t("vSeeN"), x.list.length)}</button>
            <button class="ghost" onclick={() => go(x.to)}>{$t("goListings")}</button>
          </div>
        </div>
      {/each}
    </section>
  {/if}

  {#if shopIssues.length}
    <section>
      <h3>{$t("vYourShop")}</h3>
      {#each shopIssues as x (x.id)}
        <div class="issue"><div><b>{x.h}</b><p>{x.p}{#if x.list.length} {x.list.join(" · ")}{/if}</p></div><button class="ghost" onclick={() => go(x.to)}>{$t("edit")}</button></div>
      {/each}
    </section>
  {/if}

  {#if good.length}
    <section>
      <h3>{$t("vOnTrack")}</h3>
      {#each good as g}<div class="issue ok"><b>✓ {g}</b></div>{/each}
    </section>
  {/if}

  <section>
    <h3>{$t("vMoreTips")}</h3>
    <div class="tips">
      <a class="tip" href={SITE_URL + "/faq/#sellers"} target="_blank" rel="noreferrer"><b>{$t("vTip1")}</b><span>{$t("vTip1P")}</span><u>{$t("vGetTips")}</u></a>
      <a class="tip" href={SITE_URL + "/help/"} target="_blank" rel="noreferrer"><b>{$t("vTip2")}</b><span>{$t("vTip2P")}</span><u>{$t("vGetTips")}</u></a>
      <a class="tip" href={SITE_URL + "/faq/#sellers"} target="_blank" rel="noreferrer"><b>{$t("vTip3")}</b><span>{$t("vTip3P")}</span><u>{$t("vGetTips")}</u></a>
    </div>
  </section>
{/if}

<style>
  .lead { font-size: 22px; margin: 4px 0; }
  section { margin-top: 32px; max-width: 900px; }
  h3 { font-size: 20px; margin: 0 0 4px; }
  .issue { display: flex; justify-content: space-between; gap: 16px; align-items: start; border: 1px solid var(--line); border-radius: 12px; padding: 16px 18px; margin-top: 10px; }
  .issue p { margin: 4px 0 0; color: var(--soft); }
  .issue ul { margin: 8px 0 0; padding-left: 18px; color: var(--soft); font-size: 14px; }
  .issue.ok b { color: var(--ok); }
  .btns { display: flex; gap: 10px; align-items: center; flex: none; }
  .link { all: unset; cursor: pointer; text-decoration: underline; font-weight: 600; }
  .link:focus-visible { outline: 3px solid var(--blue); }
  .tips { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 14px; margin-top: 10px; }
  .tip { display: grid; gap: 6px; align-content: start; border: 1px solid var(--line); border-radius: 12px; padding: 16px 18px; color: var(--ink); text-decoration: none; }
  .tip span { color: var(--soft); }
  .tip:hover { box-shadow: 0 6px 20px rgba(17, 17, 17, .08); }
</style>
