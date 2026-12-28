// "Paste a link": a seller who already sells on their OWN website pastes the link of their
// product and the listing is filled from it (ui/src/views/AiFill.svelte).
//
// Marketplaces are refused on purpose. Etsy's API terms forbid automated systems from reading
// its pages without written permission, and others have similar rules: those sellers use the
// file their marketplace gives them (Import), or copy the text of their own listing.
//
// POST /api/link {store, url} -> {title, description, price, currency, options, photos: [data URL]}
//   with {photos: false} the photos stay addresses ("images").
// POST /api/link/shop {store, url} -> all products of the seller's own website, for the Import screen:
//   {products: [...]} from the open product lists of Shopify and WooCommerce, or {links: [...]} (product
//   pages from the sitemap, which the app then reads one by one with /api/link).
// GET /api/link/img?store=&u= -> a photo from a website that shop has just had read.
// Only public https pages, asked for by the seller; DAILY requests a day per shop.
import { photoHeaders } from "./imagetype.js";
import { loadMembers } from "./members.js";

const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "POST, OPTIONS" };
const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...cors } });
export const linkPreflight = () => new Response(null, { headers: cors });

const ID = /^[A-Za-z0-9_-]{20,120}$/;
const DAILY = 200, PHOTOS = 6, PAGE_MAX = 3_000_000, PHOTO_MAX = 4_000_000, PHOTOS_MAX = 14_000_000;
const MARKETS = /(^|\.)(etsy|amazon|ebay|aliexpress|alibaba|temu|shein|walmart|redbubble|zazzle|wish|vinted|depop|poshmark|mercari|trendyol|hepsiburada|n11|facebook|instagram|pinterest|tiktok)\.(com?\.)?[a-z]{2,3}$|(^|\.)(etsy\.me|amzn\.\w+|a\.co|ebay\.us|pin\.it|fb\.me)$/i;

/** "etsy", "market" (another marketplace), "bad" (not a public web page) or "" (may be read). */
export function linkProblem(u) {
  const h = u.hostname.toLowerCase();
  if (/(^|\.)(etsy\.[a-z.]+)$|(^|\.)etsy\.me$/.test(h)) return "etsy";
  if (MARKETS.test(h)) return "market";
  if (u.protocol !== "https:" || u.port || u.username || !/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z][a-z0-9-]+$/.test(h) || /\.(local|localhost|internal|test|example|invalid|onion)$/.test(h) || /(^|\.)peer-craft\.com$/.test(h)) return "bad";
  return "";
}

/** Follows redirects itself, so that every address on the way is checked. */
async function open(url, accept) {
  let u = url;
  for (let i = 0; i < 5; i++) {
    const p = linkProblem(u);
    if (p) throw new Error(p);
    const res = await fetch(u.toString(), { redirect: "manual", signal: AbortSignal.timeout(12000), headers: { accept, "user-agent": "Mozilla/5.0 (compatible; PeerCraft-link/1.0; +https://peer-craft.com)" } });
    const to = res.status >= 300 && res.status < 400 && res.headers.get("location");
    if (!to) return { res, url: u };
    await res.body?.cancel();
    u = new URL(to, u);
  }
  throw new Error("unreadable");
}
/** The body, or null when it is longer than `max` bytes. */
async function bytes(res, max) {
  if (Number(res.headers.get("content-length") || 0) > max || !res.body) { await res.body?.cancel(); return null; }
  const parts = []; let n = 0;
  const r = res.body.getReader();
  for (;;) {
    const { done, value } = await r.read();
    if (done) break;
    n += value.length;
    if (n > max) { await r.cancel(); return null; }
    parts.push(value);
  }
  const out = new Uint8Array(n); let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", eacute: "é", egrave: "è", agrave: "à", ccedil: "ç", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", ndash: "–", mdash: "—", hellip: "…" };
const char = n => (n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "");
const decode = s => String(s).replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (m, x, d, n) => (x ? char(parseInt(x, 16)) : d ? char(Number(d)) : NAMED[n] ?? m));
export const plain = s => decode(decode(String(s ?? "").replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<br\s*\/?>|<\/(p|li|div|h\d|tr)>/gi, "\n").replace(/<[^>]*>/g, " ")))
  .replace(/[ \t\u00a0]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();
const price = v => { const m = /^\d+(\.\d{1,2})?$/.exec(String(v ?? "").trim().replace(/^(\d+),(\d{1,2})$/, "$1.$2")); return m && Number(m[0]) > 0 ? m[0] : ""; };

/** What the page says about its product: schema.org data first, then the social-media tags. */
export function readProduct(html) {
  const metas = {};
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    const at = n => { const m = new RegExp(`\\b${n}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(tag); return m ? decode(m[1] ?? m[2]) : ""; };
    const k = (at("property") || at("name")).toLowerCase(), v = at("content").trim();
    if (k && v) (metas[k] ??= []).push(v);
  }
  let prod = null;
  const isProduct = o => [].concat(o["@type"] ?? []).some(t => /^(https?:\/\/schema\.org\/)?(Product|ProductGroup|IndividualProduct)$/.test(t));
  const look = (o, deep = 0) => {
    if (prod || !o || typeof o !== "object" || deep > 6) return;
    if (Array.isArray(o)) { for (const x of o) look(x, deep + 1); return; }
    if (isProduct(o)) { prod = o; return; }
    look(o["@graph"], deep + 1); look(o.mainEntity, deep + 1);
  };
  for (const [, body] of html.matchAll(/<script[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)) {
    try { look(JSON.parse(body.trim())); } catch {}
  }
  const first = k => metas[k]?.[0] ?? "";
  const offers = [].concat(prod?.offers ?? prod?.hasVariant?.[0]?.offers ?? []).flatMap(o => [o, ...[].concat(o?.offers ?? [])]).filter(Boolean);
  const offer = offers.find(o => price(o.price ?? o.lowPrice)) ?? {};
  const spec = [].concat(offer.priceSpecification ?? [])[0] ?? {};
  const images = [...[].concat(prod?.image ?? prod?.hasVariant?.[0]?.image ?? []).map(i => (typeof i === "string" ? i : i?.url ?? i?.contentUrl)).flat(), ...(metas["og:image:secure_url"] ?? []), ...(metas["og:image"] ?? [])];
  return {
    product: !!prod || /product/i.test(first("og:type")) || !!first("product:price:amount"),
    title: plain(prod?.name || first("og:title") || /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]).slice(0, 200),
    description: plain(prod?.description || first("og:description") || first("description")).slice(0, 4000),
    price: price(offer.price ?? offer.lowPrice ?? spec.price) || price(first("product:price:amount") || first("og:price:amount")),
    currency: String(offer.priceCurrency || spec.priceCurrency || first("product:price:currency") || first("og:price:currency") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 3),
    images: images.filter(i => typeof i === "string" && i), options: [],
  };
}

/** Shopify shops also give every photo and choice of a product as data, next to its page. */
export function fromShopify(p, was) {
  return { ...was, product: true, title: plain(p.title).slice(0, 200) || was.title, description: plain(p.body_html).slice(0, 4000) || was.description,
    price: price(p.variants?.[0]?.price) || was.price,
    images: (p.images ?? []).map(i => i?.src).filter(Boolean).concat(was.images),
    options: (p.options ?? []).filter(o => o?.name && !(o.name === "Title" && o.values?.[0] === "Default Title")).slice(0, 3).map(o => ({ name: String(o.name).slice(0, 40), values: (o.values ?? []).map(v => String(v).slice(0, 40)).slice(0, 70) })).filter(o => o.values.length) };
}

function base64(b) {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(s);
}
async function photo(src, page) {
  try {
    const u = new URL(src, page);
    if (u.protocol === "http:") u.protocol = "https:";
    const { res } = await open(u, "image/jpeg,image/png,image/webp,image/*;q=0.5");
    const type = (res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (!res.ok || !/^image\/(jpeg|png|webp|gif)$/.test(type)) { await res.body?.cancel(); return null; }
    const b = await bytes(res, PHOTO_MAX);
    return b && b.length > 1000 ? { type, b } : null;
  } catch { return null; }
}

/** The shop and address of a request, once both are fine and today's limit is not reached; else {bad: Response}. */
async function asked(env, request, ensureStore) {
  if (!env.MEMBERS) return { bad: json({ error: "off" }, 503) };
  let body;
  try { body = await request.json(); } catch { return { bad: json({ error: "bad" }, 400) }; }
  const { store, url } = body || {};
  if (!ID.test(store || "")) return { bad: json({ error: "bad store" }, 400) };
  let u;
  try { u = new URL(String(url).slice(0, 2000)); } catch { return { bad: json({ error: "bad" }, 400) }; }
  if (u.protocol === "http:") u.protocol = "https:";
  const problem = linkProblem(u);
  if (problem) return { bad: json({ error: problem }, 422) };
  if (!(await loadMembers(env)).stores[store] && !(await ensureStore(store))) return { bad: json({ error: "unknown shop" }, 404) };
  const key = `link:${new Date().toISOString().slice(0, 10)}:${store}`;
  const used = Number((await env.MEMBERS.get(key)) || 0);
  if (used >= DAILY) return { bad: json({ error: "limit" }, 429) };
  await env.MEMBERS.put(key, String(used + 1), { expirationTtl: 2 * 86400 });
  return { u, store, body };
}

export async function readLink(env, request, ensureStore) {
  const { bad, u, store, body } = await asked(env, request, ensureStore);
  if (bad) return bad;
  let got, page;
  try {
    const { res, url: at } = await open(u, "text/html,application/xhtml+xml");
    page = at;
    if (!res.ok || !/html/i.test(res.headers.get("content-type") || "")) { await res.body?.cancel(); return json({ error: "unreadable" }, 422); }
    const b = await bytes(res, PAGE_MAX);
    if (!b) return json({ error: "unreadable" }, 422);
    const html = new TextDecoder().decode(b);
    got = readProduct(html);
    const m = /^(.*\/products\/[^/]+)\/?$/.exec(page.pathname);
    if (m && /cdn\.shopify\.com|\/cdn\/shop\//.test(html)) {
      try {
        const { res: r } = await open(new URL(m[1] + ".json", page), "application/json");
        const d = r.ok ? await bytes(r, PAGE_MAX) : null;
        const p = d && JSON.parse(new TextDecoder().decode(d)).product;
        if (p?.title) got = fromShopify(p, got);
      } catch {}
    }
  } catch (e) {
    return json({ error: ["etsy", "market", "bad"].includes(e.message) ? e.message : "unreadable" }, 422);
  }
  if (!got.product || !got.title) return json({ error: "no product" }, 422);

  // The same photo often comes twice, once per size: one of each, in the page's order.
  const seen = new Set();
  const srcs = got.images.filter(i => { const k = i.replace(/^https?:/, "").replace(/[?#].*$/, ""); return !seen.has(k) && seen.add(k); }).slice(0, PHOTOS);
  if (body.photos === false) {
    const { images, product, ...rest } = got;
    const list = srcs.map(s => { try { return new URL(s, page).toString().replace(/^http:/, "https:"); } catch { return ""; } }).filter(Boolean);
    await allow(env, store, list);
    return json({ ...rest, images: list });
  }
  const photos = []; let sum = 0;
  for (const x of await Promise.all(srcs.map(s => photo(s, page)))) {
    if (!x || sum + x.b.length > PHOTOS_MAX) continue;
    sum += x.b.length;
    photos.push(`data:${x.type};base64,${base64(x.b)}`);
  }
  const { images: _i, product: _p, ...rest } = got;
  return json({ ...rest, photos });
}

// ---- All products of the seller's own website ----

/** The photo addresses' sites, so that /api/link/img may bring photos from them for a day. */
async function allow(env, store, images) {
  const hosts = new Set(images.map(i => { try { return new URL(i).hostname; } catch { return ""; } }).filter(Boolean));
  const key = "linkhosts:" + store, have = (await env.MEMBERS.get(key, { type: "json" })) || [];
  const all = [...new Set([...have, ...hosts])].slice(-20);
  if (all.length !== have.length) await env.MEMBERS.put(key, JSON.stringify(all), { expirationTtl: 86400 });
}
export async function linkImage(env, url) {
  const store = url.searchParams.get("store") || "", no = s => new Response("Not available", { status: s, headers: cors });
  let u;
  try { u = new URL(url.searchParams.get("u") || ""); } catch { return no(400); }
  if (!ID.test(store) || linkProblem(u) || !((await env.MEMBERS.get("linkhosts:" + store, { type: "json" })) || []).includes(u.hostname)) return no(403);
  const x = await photo(u, u);
  return x ? new Response(x.b, { headers: { ...photoHeaders(x.type), "cache-control": "public, max-age=86400", ...cors } }) : no(415);
}

async function data(u) {
  const { res } = await open(u, "application/json");
  if (!res.ok || !/json/i.test(res.headers.get("content-type") || "")) { await res.body?.cancel(); return null; }
  const b = await bytes(res, 8_000_000);
  try { return b && JSON.parse(new TextDecoder().decode(b)); } catch { return null; }
}
/** Page after page until one is short; at most 500 products. */
async function pages(at, pick) {
  const out = [];
  for (let n = 1; n <= 5; n++) {
    const l = pick(await data(at(n)).catch(e => { if (["etsy", "market", "bad"].includes(e.message)) throw e; return null; }));
    if (!Array.isArray(l)) return n === 1 ? null : out;
    out.push(...l);
    if (l.length < 100) break;
  }
  return out;
}
const EMPTY = { product: true, title: "", description: "", price: "", currency: "", images: [], options: [] };
/** One product of WooCommerce's open store list; its prices are whole numbers of the smallest coin. */
export function fromWoo(p) {
  const m = p.prices || {}, unit = Number(m.currency_minor_unit ?? 2);
  return { ...EMPTY, title: plain(p.name).slice(0, 200), description: plain(p.description || p.short_description).slice(0, 4000),
    price: Number(m.price) > 0 ? (Number(m.price) / 10 ** unit).toFixed(2) : "", currency: String(m.currency_code || "").slice(0, 3),
    images: (p.images || []).map(i => i && i.src).filter(Boolean), tags: (p.tags || []).map(t => plain(t.name)),
    options: (p.attributes || []).filter(a => a && a.has_variations && a.name && a.terms?.length).slice(0, 3).map(a => ({ name: plain(a.name).slice(0, 40), values: a.terms.map(x => plain(x.name).slice(0, 40)).slice(0, 70) })) };
}
/** Product pages named in a sitemap (or the sitemaps it points to that are about products). */
async function mapLinks(root) {
  const locs = async u => {
    const { res } = await open(u, "application/xml,text/xml");
    const b = res.ok ? await bytes(res, PAGE_MAX) : null;
    return b ? [...new TextDecoder().decode(b).matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*([^<\]]+?)\s*(?:\]\]>)?\s*<\/loc>/gi)].map(m => decode(m[1])) : [];
  };
  let l = await locs(new URL("/sitemap.xml", root));
  const maps = l.filter(x => /\.xml(\?|$)/i.test(x));
  if (maps.length) l = (await Promise.all([...maps.filter(x => /product|shop|store|urun/i.test(x)), ...maps].slice(0, 3).map(x => locs(new URL(x)).catch(() => [])))).flat();
  const host = root.hostname.replace(/^www\./, "");
  return [...new Set(l)].filter(x => { try { const u = new URL(x); return u.hostname.replace(/^www\./, "") === host && /\/(products?|product-page|produits?|produkte?|productos?|prodotti|shop|store|boutique|urun(ler)?|item|listing)\/[^/]+/i.test(u.pathname) && !/\/(category|categorie|collections?|tag|cart|page)\//i.test(u.pathname); } catch { return false; } }).slice(0, 100);
}

export async function readShop(env, request, ensureStore) {
  const { bad, u, store } = await asked(env, request, ensureStore);
  if (bad) return bad;
  try {
    // Where the address really leads (www or not), before asking for lists there.
    const { res, url } = await open(new URL("/", u), "text/html");
    await res.body?.cancel();
    const root = new URL("/", url);
    let list = null;
    const shopify = await pages(n => new URL(`/products.json?limit=100&page=${n}`, root), d => d?.products);
    if (shopify?.length) {
      const cur = String((await data(new URL("/meta.json", root)).catch(() => null))?.currency || "").slice(0, 3);
      list = shopify.map(p => ({ ...fromShopify(p, EMPTY), currency: cur, tags: [].concat(p.tags ?? []).flatMap(t => String(t).split(",")).map(t => t.trim()).filter(Boolean) }));
    } else {
      const woo = await pages(n => new URL(`/wp-json/wc/store/v1/products?per_page=100&page=${n}`, root), d => d);
      if (woo?.length) list = woo.map(fromWoo);
    }
    if (list) {
      list = list.filter(p => p.title).map(({ product, ...p }) => ({ ...p, images: [...new Set(p.images)].slice(0, 10).map(i => String(i).replace(/^http:/, "https:")) }));
      await allow(env, store, list.flatMap(p => p.images));
      return json({ products: list });
    }
    const links = await mapLinks(root).catch(() => []);
    return links.length ? json({ links }) : json({ error: "no product" }, 422);
  } catch (e) {
    return json({ error: ["etsy", "market", "bad"].includes(e.message) ? e.message : "unreadable" }, 422);
  }
}
