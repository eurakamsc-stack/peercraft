<script lang="ts">
  import { IS_WEB } from "../lib/webseller";
  import { SITE as SITE_URL } from "../lib/site";
  // Smaller Shop Manager pages: messages, problem reports, marketing, help.
  import type { Api, Item, Product, Report, Store } from "../lib/api";
  import { b64, isPhysical, item, saleNow, sameHash } from "../lib/api";
  import { fill, lang, t } from "../lib/i18n";
  import Messages from "./Messages.svelte";

  let { api, page, part = "", go = () => {} }: { api: Api; page: "msgs" | "reports" | "marketing" | "help"; part?: "" | "social" | "showcase" | "visibility"; go?: (v: "editshop" | "shop") => void } = $props();
  let products: Item<Product>[] = $state([]);

  let store: Item<Store> | null = $state(null);
  let reports: { r: Item<Report>; title: string }[] = $state([]);
  let loaded = $state(false);
  let copied = $state(false);

  async function load() {
    const mine = (await api.allStores()).filter(x => sameHash(x.author, api.me())).sort((a, b) => a.time - b.time);
    store = mine[0] ?? null;
    if (store) store = (await api.getStore(store.hash)) ?? store;
    if (page === "marketing" && store) products = await api.productsForStore(store.hash);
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

  let shopUrl = $derived.by(() => { const s = store as Item<Store> | null; return s ? `${SITE_URL}/shop/#/s/${encodeURIComponent(b64(s.hash))}` : ""; });
  const enc = encodeURIComponent;
  let shares = $derived.by(() => {
    const u = enc(shopUrl), txt = enc(store?.value.tagline || store?.value.name || "");
    return [
      ["Facebook", `https://www.facebook.com/sharer/sharer.php?u=${u}`],
      ["Pinterest", `https://pinterest.com/pin/create/button/?url=${u}&description=${txt}`],
      ["WhatsApp", `https://wa.me/?text=${txt}%20${u}`],
      ["X", `https://x.com/intent/post?text=${txt}&url=${u}`],
      ["E-mail", `mailto:?subject=${txt}&body=${u}`],
    ];
  });

  // Listing quality: the things that help buyers find and trust a listing.
  type Fix = { title: string; miss: string[] };
  let fixes = $derived.by(() => {
    const out: Fix[] = [];
    for (const p of products) {
      const v = p.value, miss: string[] = [];
      if (!v.cover_image) miss.push($t("qCover"));
      else if ((v.images?.length ?? 0) < 2) miss.push($t("qPhotos"));
      if ((v.tags?.length ?? 0) < 5) miss.push($t("qTags"));
      if ((v.description ?? "").trim().length < 160) miss.push($t("qDesc"));
      if ((v.title ?? "").trim().length < 25) miss.push($t("qTitle"));
      if (isPhysical(v) && v.stock === 0) miss.push($t("qStock"));
      if (miss.length) out.push({ title: v.title, miss });
    }
    return out.sort((a, b) => b.miss.length - a.miss.length);
  });
  let shopFixes = $derived.by(() => {
    const s = store?.value, out: string[] = [];
    if (!s) return out;
    if (!s.logo) out.push($t("qLogo"));
    if (!s.banner) out.push($t("qBanner"));
    if (!s.tagline) out.push($t("qTagline"));
    if ((s.description ?? "").trim().length < 100) out.push($t("qAbout"));
    if (!s.policies) out.push($t("qPolicies"));
    if (!s.location) out.push($t("qLocation"));
    return out;
  });
  let showAllFixes = $state(false);

  // Web showcase membership: status and Stripe links come from peer-craft.com (web/src/members.js).
  type Member = { status: string; trial_ends: number; paid_until: number; links: { month: string; year: string; portal: string }; tier?: { max: number; price: number; link: string }; web?: boolean };
  let member: Member | null = $state(null);
  let memberErr = $state(false);
  async function loadMember() {
    if (!store) return;
    try {
      const r = await fetch(`${SITE_URL}/api/member/${encodeURIComponent(b64(store.hash))}${IS_WEB ? "?web=1" : ""}`, { cache: "no-store" });
      member = r.ok ? await r.json() : null; memberErr = !r.ok;
      // Browser shops have their own prices (members.js WEB_TIERS). If the site doesn't know yet that
      // this is a browser shop, never show the app's links, so price shown and charged can't differ.
      if (IS_WEB && member && !member.web) { member.links = { ...member.links, month: "", year: "" }; member.tier = undefined; }
    } catch { memberErr = true; }
  }
  $effect(() => { if (page === "marketing" && loaded && store) loadMember(); });
  const day = (ms: number) => new Date(ms).toLocaleDateString();
  let memberLine = $derived.by(() => {
    const m = member;
    if (!m) return "";
    if (m.status === "active") return fill($t("vitActive"), day(m.paid_until));
    if (m.status === "free") return $t("vitFree");
    if (m.status === "canceled") return fill($t("vitCanceled"), day(m.paid_until));
    if (m.status === "expired") return $t("vitExpired");
    return fill($t("vitTrial"), day(m.trial_ends));
  });

  async function copy() { await navigator.clipboard.writeText(shopUrl); copied = true; setTimeout(() => (copied = false), 1500); }
</script>

{#if page === "msgs"}
  <Messages {api} />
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
  <h1>{part === "showcase" ? $t("vitTitle") : part === "visibility" ? $t("nVisibility") : part === "social" ? $t("nSocial") : $t("marketing")}</h1>
  {#if !loaded}<p class="muted">…</p>
  {:else if store}
    {#if !part || part === "social"}
    <div class="card">
      <b>{$t("shareShop")}</b>
      <p class="muted">{$t("shareShopP")}</p>
      <div class="row"><code>{shopUrl}</code><button class="ghost" onclick={copy}>{copied ? $t("copied") : $t("copy")}</button></div>
      <div class="row share">
        {#each shares as [name, href]}<a class="ghost pill" {href} target="_blank" rel="noreferrer">{name}</a>{/each}
      </div>
    </div>

    {/if}
    {#if !part || part === "showcase"}
    <div class="card vit">
      <div class="row between"><b>{$t("vitTitle")}</b><a class="link" href={SITE_URL + "/pricing/"} target="_blank" rel="noreferrer">{$t("vitMore")}</a></div>
      <p class="muted">{$t("vitHelp")}</p>
      {#if memberErr}<p class="muted">{$t("vitOffline")}</p>
      {:else if member}
        <p class={"st " + member.status}>{memberLine}</p>
        <div class="row">
          {#if member.status !== "active" && member.status !== "free"}
            {#if member.links.month}<a class="btn" href={member.links.month} target="_blank" rel="noreferrer" onclick={() => setTimeout(loadMember, 60000)}>{$t("vitMonth")}</a>{/if}
            {#if member.links.year}<a class="ghost pill" href={member.links.year} target="_blank" rel="noreferrer" onclick={() => setTimeout(loadMember, 60000)}>{$t("vitYear")}</a>{/if}
            {#if member.tier?.link}<a class="btn" href={member.tier.link} target="_blank" rel="noreferrer" onclick={() => setTimeout(loadMember, 60000)}>{$t("vitMonth").replace(/9[.,]99|5/, $lang === "en" ? String(member.tier.price) : String(member.tier.price).replace(".", ","))}</a>{/if}
            {#if !member.links.month && !member.links.year && !member.tier?.link}<span class="muted">{$t("vitSoon")}</span>{/if}
          {/if}
          {#if (member.status === "active" || member.status === "canceled") && member.links.portal}<a class="ghost pill" href={member.links.portal} target="_blank" rel="noreferrer">{$t("vitManage")}</a>{/if}
        </div>
        {#if (member.links.month || member.tier?.link) && member.status !== "active" && member.status !== "free"}<p class="muted small">{$t("vitAfterPay")}</p>{/if}
      {:else}<p class="muted">…</p>{/if}
    </div>

    {/if}
    {#if !part}
    <div class="card">
      <div class="row between"><b>{$t("offersTitle")}</b><button class="ghost" onclick={() => go("editshop")}>{$t("edit")}</button></div>
      <p class="muted">{$t("offersHelp")}</p>
      <ul class="offers">
        <li><span>{$t("shopSaleNow")}</span><b>{saleNow(store.value) ? `${saleNow(store.value)}%` + (store.value.sale_until ? ` · ${$t("until")} ${new Date(store.value.sale_until).toLocaleDateString()}` : "") : $t("notRunning")}</b></li>
        {#each store.value.discounts ?? [] as d}<li><span><code>{d.code}</code></span><b>{d.free_shipping ? $t("freeShipping") : d.amount ? `${d.amount} ${store.value.currency ?? ""}` : `${d.percent}%`}</b></li>{/each}
        {#if !(store.value.discounts ?? []).length}<li><span>{$t("discountCodes")}</span><b>{$t("none")}</b></li>{/if}
      </ul>
    </div>

    {/if}
    {#if !part || part === "visibility"}
    <div class="card">
      <b>{$t("qualityTitle")}</b>
      <p class="muted">{$t("qualityHelp")}</p>
      {#if shopFixes.length}
        <p><b>{$t("qShop")}:</b> {shopFixes.join(" · ")} <button class="link" onclick={() => go("editshop")}>{$t("edit")}</button></p>
      {/if}
      {#if !fixes.length && !shopFixes.length}<p>✓ {$t("qAllGood")}</p>
      {:else if fixes.length}
        <p>{fill($t("qListingsN"), fixes.length, products.length)}</p>
        <ul class="fixes">
          {#each fixes.slice(0, showAllFixes ? fixes.length : 6) as f}
            <li><b>{f.title}</b><span class="muted">{f.miss.join(" · ")}</span></li>
          {/each}
        </ul>
        <div class="row">
          {#if fixes.length > 6}<button class="ghost" onclick={() => (showAllFixes = !showAllFixes)}>{showAllFixes ? $t("showLess") : fill($t("showAllN"), fixes.length)}</button>{/if}
          <button class="ghost" onclick={() => go("shop")}>{$t("goListings")}</button>
        </div>
      {/if}
    </div>
    {/if}
  {:else}<div class="empty">{$t("openShopFirst")}</div>{/if}
{:else}
  <h1>{$t("nHelpCenter")}</h1>
  <p class="row"><a class="ghost pill" href={SITE_URL + "/help/"} target="_blank" rel="noreferrer">peer-craft.com/help ↗</a><a class="ghost pill" href={SITE_URL + "/faq/#sellers"} target="_blank" rel="noreferrer">{$t("nHandbook")} ↗</a><a class="ghost pill" href={SITE_URL + "/ideas/?who=seller"} target="_blank" rel="noreferrer">{$t("nIdeas")} ↗</a></p>
  <div class="card"><b>{$t("ctTitle")}</b><p>{$t("ctBody")}</p><p class="row"><a class="pill" href={SITE_URL + "/contact/?from=app&amp;topic=sell"} target="_blank" rel="noreferrer">{$t("fContact")} ↗</a></p></div>
  {#each [1, 2, 3, 4] as n}
    <details class="card"><summary><b>{$t(("hq" + n) as any)}</b></summary><p>{$t(("ha" + n) as any)}</p></details>
  {/each}
{/if}

<style>
  .card { border: 1px solid var(--line); border-radius: 14px; padding: 16px 18px; margin-bottom: 12px; }
  .card p { margin: 8px 0; }
  .row { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
  .st { font-weight: 600; }
  .st.expired { color: #b91c1c; }
  .st.active, .st.free { color: #167a3a; }
  .row code { overflow-wrap: anywhere; }
  summary { cursor: pointer; }
  .between { justify-content: space-between; }
  .share { margin-top: 10px; }
  .pill { text-decoration: none; display: inline-flex; align-items: center; }
  .offers, .fixes { list-style: none; padding: 0; margin: 8px 0; }
  .offers li { display: flex; justify-content: space-between; padding: 8px 0; border-top: 1px solid var(--line); }
  .fixes li { display: grid; gap: 2px; padding: 8px 0; border-top: 1px solid var(--line); }
  .link { all: unset; cursor: pointer; text-decoration: underline; }
</style>
