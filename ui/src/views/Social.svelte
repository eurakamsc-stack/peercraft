<script lang="ts">
  import { SITE as SITE_URL } from "../lib/site";
  // Social media: make a ready post (picture + text + link) from the shop's own news,
  // then copy it or open a social site to share. Nothing is posted by PeerCraft itself.
  import type { Api, Item, Product, Store } from "../lib/api";
  import { b64, sameHash } from "../lib/api";
  import { fill, t } from "../lib/i18n";

  let { api }: { api: Api } = $props();
  let store = $state<Item<Store> | null>(null);
  let products: Item<Product>[] = $state([]);
  let sold = $state(0);
  let review: { rating: number; comment: string; p: Item<Product> } | null = $state(null);
  let loaded = $state(false);

  async function load() {
    const mine = (await api.allStores()).filter(x => sameHash(x.author, api.me())).sort((a, b) => a.time - b.time);
    store = mine[0] ?? null;
    if (store) {
      store = (await api.getStore(store.hash)) ?? store;
      products = (await api.productsForStore(store.hash)).sort((a, b) => b.time - a.time);
      let best = 0;
      for (const p of products.slice(0, 60)) for (const r of await api.reviewsForProduct(p.hash).catch(() => [])) {
        if (r.time > best && r.value.comment) { best = r.time; review = { rating: r.value.rating, comment: r.value.comment, p }; }
      }
    }
    sold = (await api.mySales().catch(() => [])).length;
    loaded = true;
  }
  load();

  const shopUrl = () => (store ? `${SITE_URL}/shop/#/s/${encodeURIComponent(b64(store.hash))}` : "");
  const itemUrl = (p: Item<Product>) => `${SITE_URL}/shop/#/p/${encodeURIComponent(b64(p.hash))}`;

  // The shop's listings as a file Facebook, Google and Pinterest read by themselves (web/src/feed.js).
  const feedUrl = () => (store ? `${SITE_URL}/shop/feed/${b64(store.hash)}.xml` : "");
  let feedCopied = $state(false);
  async function copyFeed() { await navigator.clipboard.writeText(feedUrl()); feedCopied = true; setTimeout(() => (feedCopied = false), 1500); }

  type Kind = "listing" | "milestone" | "review" | "blank";
  let step = $state(0); // 0 closed, 1 choose, 2 edit
  let kind = $state<Kind>("listing");
  let pick = $state<Item<Product> | null>(null);
  let text = $state("");
  let image = $state("");
  let link = $state("");
  let copied = $state(false);

  function start(k: Kind = "listing", p: Item<Product> | null = null) { kind = k; pick = p; step = p ? 2 : 1; if (p) build(); }
  function build() {
    const name = store?.value.name ?? "";
    const p = pick ?? products[0] ?? null;
    if (kind === "listing" && p) { text = fill($t("soNewText"), p.value.title, name); image = p.value.cover_image ?? ""; link = itemUrl(p); }
    else if (kind === "milestone") { text = fill($t("soMileText"), sold, name); image = store?.value.logo ?? ""; link = shopUrl(); }
    else if (kind === "review" && review) { text = fill($t("soRevText"), "★".repeat(review.rating), review.comment.slice(0, 200)); image = review.p.value.cover_image ?? ""; link = itemUrl(review.p); }
    else { text = ""; image = store?.value.logo ?? ""; link = shopUrl(); }
    step = 2;
  }
  let full = $derived(`${text.trim()}\n${link}`.trim());
  const enc = encodeURIComponent;
  let shares = $derived([
    ["Facebook", `https://www.facebook.com/sharer/sharer.php?u=${enc(link)}`],
    ["Pinterest", `https://pinterest.com/pin/create/button/?url=${enc(link)}&description=${enc(text)}`],
    ["X", `https://x.com/intent/post?text=${enc(text)}&url=${enc(link)}`],
    ["WhatsApp", `https://wa.me/?text=${enc(full)}`],
    ["E-mail", `mailto:?subject=${enc(store?.value.name ?? "")}&body=${enc(full)}`],
  ]);
  async function copy() { await navigator.clipboard.writeText(full); copied = true; setTimeout(() => (copied = false), 1500); }
  function savePic() {
    if (!image) return;
    const a = Object.assign(document.createElement("a"), { href: image, download: "peercraft-post" + (image.startsWith("data:image/png") ? ".png" : ".jpg") });
    a.click();
  }
</script>

<div class="top"><h1>{$t("nSocial")}</h1><button class="btn" disabled={!store} onclick={() => start()}>+ {$t("soCreate")}</button></div>
{#if !loaded}<p class="muted">…</p>
{:else if !store}<div class="empty">{$t("openShopFirst")}</div>
{:else}
  {#if step}
    <div class="wiz" role="dialog" aria-label={$t("soCreate")}>
      <div class="whead"><b>{step === 1 ? $t("soChoose") : $t("soEdit")}</b><span class="muted small">{fill($t("soStep"), step, 2)}</span></div>
      {#if step === 1}
        <div class="choices">
          {#each [["listing", "soLatest", products[0]?.value.title ?? ""], ["milestone", "soMile", fill($t("salesN"), sold)], ["review", "soReview", review?.comment.slice(0, 60) ?? ""], ["blank", "soBlank", ""]] as [k, label, sub]}
            <label class="ch" class:off={(k === "listing" && !products.length) || (k === "review" && !review)}>
              <input type="radio" name="kind" value={k} bind:group={kind} disabled={(k === "listing" && !products.length) || (k === "review" && !review)} />
              <span><b>{$t(label as any)}</b>{#if sub}<small class="muted">{sub}</small>{/if}</span>
            </label>
          {/each}
        </div>
        <div class="row end"><button class="ghost" onclick={() => (step = 0)}>{$t("cancel")}</button><button class="btn" onclick={build}>{$t("next")}</button></div>
      {:else}
        <div class="post">
          {#if image}<img src={image} alt="" />{:else}<div class="noimg">{store.value.name.charAt(0)}</div>{/if}
          <div class="ptext">
            <textarea rows="5" bind:value={text} maxlength="500" placeholder={$t("soTextPh")}></textarea>
            <code>{link}</code>
          </div>
        </div>
        <p class="muted small">{$t("soHow")}</p>
        <div class="row">
          <button class="btn" onclick={copy}>{copied ? $t("copied") : $t("soCopy")}</button>
          {#if image}<button class="ghost" onclick={savePic}>⬇ {$t("soSavePic")}</button>{/if}
          {#each shares as [name, href]}<a class="ghost pill" {href} target="_blank" rel="noreferrer">{name}</a>{/each}
        </div>
        <div class="row end"><button class="ghost" onclick={() => (step = 1)}>{$t("back")}</button><button class="ghost" onclick={() => (step = 0)}>{$t("done")}</button></div>
      {/if}
    </div>
  {/if}

  {#if sold > 0}
    <section class="rec">
      <span class="small muted up">{$t("soRecommended")}</span>
      <h2>{$t("soMileT")}</h2>
      <p class="muted">{fill($t("soMileP"), sold)}</p>
      <button class="ghost" onclick={() => { kind = "milestone"; build(); }}>{$t("soShare")}</button>
    </section>
  {/if}

  <section class="rec">
    <h2>{$t("fdTitle")}</h2>
    <p class="muted">{$t("fdHelp")}</p>
    <div class="row"><code class="feed">{feedUrl()}</code><button class="ghost" onclick={copyFeed}>{feedCopied ? $t("copied") : $t("copyLink")}</button></div>
  </section>

  <h2>{$t("soNewItems")}</h2>
  <p class="muted">{$t("soNewItemsP")}</p>
  <div class="grid">
    {#each products.slice(0, 24) as p (p.key)}
      <div class="it">
        {#if p.value.cover_image}<img src={p.value.cover_image} alt="" loading="lazy" />{:else}<div class="noimg sm">{p.value.title.charAt(0)}</div>{/if}
        <span class="ttl">{p.value.title}</span>
        <button class="ghost sm" onclick={() => { pick = p; kind = "listing"; build(); window.scrollTo({ top: 0, behavior: "smooth" }); }}>{$t("soShare")}</button>
      </div>
    {/each}
  </div>
{/if}

<style>
  .feed { overflow-wrap: anywhere; font-size: 13px; color: var(--soft); flex: 1; min-width: 200px; }
  .top { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .wiz { border: 1px solid var(--line); border-radius: 16px; padding: 18px 20px; display: grid; gap: 14px; margin: 12px 0 28px; max-width: 760px; box-shadow: 0 10px 30px rgba(17, 17, 17, .08); }
  .whead { display: flex; justify-content: space-between; align-items: baseline; }
  .choices { display: grid; gap: 8px; }
  .ch { display: flex; gap: 10px; align-items: center; border: 1px solid var(--line); border-radius: 12px; padding: 12px 14px; cursor: pointer; }
  .ch input { width: auto; }
  .ch span { display: grid; }
  .ch.off { opacity: .5; cursor: default; }
  .row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
  .end { justify-content: flex-end; }
  .post { display: grid; grid-template-columns: 200px minmax(0, 1fr); gap: 14px; }
  .post img, .noimg { width: 200px; height: 200px; object-fit: cover; border-radius: 12px; background: var(--card); }
  .noimg { display: grid; place-items: center; font-size: 48px; font-weight: 700; color: var(--brand); }
  .noimg.sm { width: 100%; height: auto; aspect-ratio: 1; font-size: 32px; }
  .ptext { display: grid; gap: 8px; align-content: start; }
  .ptext code { overflow-wrap: anywhere; font-size: 13px; color: var(--soft); }
  @media (max-width: 640px) { .post { grid-template-columns: 1fr; } }
  .pill { text-decoration: none; display: inline-flex; align-items: center; }
  .rec { border: 1px solid var(--line); border-radius: 14px; padding: 18px 20px; margin: 20px 0 32px; max-width: 760px; background: var(--card); }
  .rec h2 { margin: 4px 0; }
  .up { text-transform: uppercase; letter-spacing: .06em; font-weight: 700; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 16px; margin-top: 12px; }
  .it { display: grid; gap: 6px; align-content: start; }
  .it img { width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: 10px; }
  .ttl { font-size: 14px; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; }
  .it .sm { justify-self: start; padding: 4px 12px; font-size: 13px; }
</style>
