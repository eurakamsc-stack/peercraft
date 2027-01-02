// Pages that search engines can read. The shop runs on "#/" addresses, which Google does not
// index, so every listing, shop and category also gets a real address:
//   /shop/p/<id>/<words-from-title>   /shop/s/<store id>   /shop/c/<group>[/<sub>]
// The worker sends the normal shop page with that item's title, description, picture and
// structured data filled in (and a plain-text copy in <main> until the app draws), then the
// app opens the matching "#/" view. /sitemap.xml lists all of them; /shop/img/<id>.jpg is the
// first photo of a listing as a normal image file (for previews and Google Images).

import { guardList, guardValue } from "./guard.js";
import { photoHeaders, photoType } from "./imagetype.js";
import { carriedTo, movedMap } from "./shopmove.js";

const SITE = "https://peer-craft.com";
// Same groups as the shop page (public/shop/index.html): one category page per group.
const GROUPS = {
  accessories: ["accessories"], art: ["handmade_art", "art"], bags: ["bags"], bath: ["bath"], books: ["books", "ebooks", "music"],
  clothing: ["clothing"], craft: ["craft", "textiles"], digital: ["templates", "ebooks", "music", "fonts", "art", "courses"],
  electronics: ["electronics"], gifts: ["jewelry", "candles", "ceramics", "handmade_art"], home: ["home", "ceramics", "candles", "textiles"], jewelry: ["jewelry"],
  kids: ["kids"], paper: ["paper", "templates"], pets: ["pets"], shoes: ["shoes"], toys: ["toys"], vintage: ["vintage"], wedding: ["wedding"],
};
const NAMES = {
  accessories: "Accessories", art: "Art & collectibles", bags: "Bags & purses", bath: "Bath & beauty", books: "Books, movies & music",
  clothing: "Clothing", craft: "Craft supplies & tools", digital: "Digital downloads", electronics: "Electronics & accessories", gifts: "Gifts",
  home: "Home & living", jewelry: "Jewelry", kids: "Kids & baby", paper: "Paper & party supplies", pets: "Pet supplies", shoes: "Shoes",
  toys: "Toys & games", vintage: "Vintage", wedding: "Weddings",
};

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const short = (s, n) => { s = String(s || "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : s; };
export const slug = t => String(t || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").split("-").slice(0, 8).join("-");
const inGroup = (p, g) => (GROUPS[g] || []).includes(p.category);
const groupOf = c => Object.keys(GROUPS).find(g => g !== "gifts" && GROUPS[g].includes(c)) || "";
const groupName = g => NAMES[g] || "Shop";
const words = k => k.replace(/[_-]+/g, " ").replace(/^./, c => c.toUpperCase());

export async function listing(env) {
  const kept = env.MEMBERS && await env.MEMBERS.get("pub:list", { type: "json" });
  if (!kept) return { dna: "", items: [] };
  let items = [];
  try { items = JSON.parse(kept.body); } catch {}
  let moved = {};
  try { moved = JSON.parse((await env.MEMBERS.get("moved")) || "{}") || {}; } catch {}
  items = (Array.isArray(items) ? items : []).filter(p => p && p.id && p.store && p.store.id && !(p.store.id in moved));
  items = await guardList(env, items);
  return { dna: kept.dna, items, at: kept.at };
}

async function shell(env, origin) {
  const r = await env.ASSETS.fetch(new Request(origin + "/shop/"));
  return r.text();
}

function fill(html, m) {
  const head = `<title>${esc(m.title)}</title>
<meta name="description" content="${esc(m.desc)}"><link rel="icon" href="/brand/peercraft-logo-black.svg" type="image/svg+xml"><link rel="canonical" href="${esc(m.url)}"><meta property="og:type" content="${m.ogType || "website"}"><meta property="og:site_name" content="PeerCraft"><meta property="og:title" content="${esc(m.title)}"><meta property="og:description" content="${esc(m.desc)}"><meta property="og:url" content="${esc(m.url)}"><meta property="og:image" content="${esc(m.image || SITE + "/img/og.jpg")}"><meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${JSON.stringify(m.ld).replace(/</g, "\\u003c")}</script>
<script>if(!location.hash)history.replaceState(null,"",location.pathname+location.search+${JSON.stringify(m.hash)})</script>`;
  html = html.replace(/<title>[\s\S]*?<meta name="twitter:card" content="summary_large_image">/, head);
  return html.replace('<main class="w" id="main" tabindex="-1"></main>', `<main class="w" id="main" tabindex="-1">${m.body}</main>`);
}

const page = (html, status = 200) => new Response(html, {
  status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" },
});

const price = p => p.price_fiat ? `${p.price_fiat} ${(p.store && p.store.currency) || "USD"}` : "";
const card = p => `<li><a href="/shop/p/${esc(p.id)}/${slug(p.title)}">${esc(p.title)}</a>${p.price_fiat ? " · " + esc(price(p)) : ""}</li>`;

function productPage(p, all) {
  const url = `${SITE}/shop/p/${p.id}/${slug(p.title)}`;
  const st = p.store || {};
  const g = groupOf(p.category);
  const img = p.photos ? `${SITE}/shop/img/${p.id}.jpg` : "";
  const offer = p.price_fiat ? {
    "@type": "Offer", price: p.price_fiat, priceCurrency: st.currency || "USD", url,
    availability: p.in_stock === false ? "https://schema.org/OutOfStock" : "https://schema.org/InStock",
    seller: { "@type": "Organization", name: st.name },
  } : undefined;
  const ld = [{
    "@context": "https://schema.org", "@type": "Product", name: p.title, description: short(p.description, 900),
    image: img ? [img] : undefined, category: g ? groupName(g) : undefined, brand: st.name ? { "@type": "Brand", name: st.name } : undefined,
    offers: offer,
    aggregateRating: p.rating_count ? { "@type": "AggregateRating", ratingValue: p.rating_avg, reviewCount: p.rating_count } : undefined,
  }, {
    "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "Shop", item: SITE + "/shop/" },
      ...(g ? [{ "@type": "ListItem", position: 2, name: groupName(g), item: `${SITE}/shop/c/${g}` }] : []),
      { "@type": "ListItem", position: g ? 3 : 2, name: p.title, item: url },
    ],
  }];
  const more = all.filter(x => x.store && x.store.id === st.id && x.id !== p.id).slice(0, 12);
  const body = `<nav class="crumbs"><a href="/shop/">Shop</a>${g ? ` › <a href="/shop/c/${esc(g)}">${esc(groupName(g))}</a>` : ""}</nav>
<article><h1>${esc(p.title)}</h1>${img ? `<img src="${esc(img)}" alt="${esc(p.title)}" width="600">` : ""}
<p><b>${esc(price(p))}</b> · <a href="/shop/s/${esc(st.id)}">${esc(st.name)}</a>${st.location ? " · " + esc(st.location) : ""}</p>
${String(p.description || "").split(/\n{2,}/).map(x => `<p>${esc(x)}</p>`).join("")}</article>
${more.length ? `<h2>More from ${esc(st.name)}</h2><ul>${more.map(card).join("")}</ul>` : ""}`;
  return { title: `${short(p.title, 70)} · ${st.name || "PeerCraft"}`, desc: short(p.description || p.title, 158), url, image: img, ogType: "product", ld, body, hash: "#/p/" + encodeURIComponent(p.id) };
}

function storePage(id, all) {
  const ps = all.filter(p => p.store.id === id);
  if (!ps.length) return null;
  const st = ps[0].store;
  const url = `${SITE}/shop/s/${id}`;
  const ld = { "@context": "https://schema.org", "@type": "Store", name: st.name, description: short(st.description || st.tagline, 300), url,
    address: st.location ? { "@type": "PostalAddress", addressCountry: st.location } : undefined,
    image: ps[0].photos ? `${SITE}/shop/img/${ps[0].id}.jpg` : undefined };
  const body = `<h1>${esc(st.name)}</h1>${st.tagline ? `<p>${esc(st.tagline)}</p>` : ""}${st.location ? `<p>${esc(st.location)}</p>` : ""}
${String(st.description || "").split(/\n{2,}/).map(x => `<p>${esc(x)}</p>`).join("")}<h2>${ps.length} items</h2><ul>${ps.map(card).join("")}</ul>`;
  return { title: `${st.name}${st.tagline ? " · " + short(st.tagline, 50) : ""} · PeerCraft`, desc: short(st.description || st.tagline || `Handmade and digital goods by ${st.name} on PeerCraft.`, 158),
    url, image: ld.image, ld, body, hash: "#/s/" + encodeURIComponent(id) };
}

function categoryPage(g, sub, all) {
  if (!(g in GROUPS) || (sub && !/^[a-z0-9_]+$/.test(sub))) return null;
  let ps = all.filter(p => inGroup(p, g));
  if (sub) ps = ps.filter(p => (p.tags || []).includes("sub:" + sub));
  if (sub && !ps.length) return null;
  const name = groupName(g) + (sub ? " · " + words(sub) : "");
  const url = `${SITE}/shop/c/${g}${sub ? "/" + sub : ""}`;
  const ld = { "@context": "https://schema.org", "@type": "CollectionPage", name, url,
    mainEntity: { "@type": "ItemList", itemListElement: ps.slice(0, 50).map((p, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE}/shop/p/${p.id}/${slug(p.title)}`, name: p.title })) } };
  const body = `<nav class="crumbs"><a href="/shop/">Shop</a></nav><h1>${esc(name)}</h1><p>Handmade and digital ${esc(name.toLowerCase())} from independent makers, sold directly with no commission.</p><ul>${ps.map(card).join("")}</ul>`;
  return { title: `${name} · Handmade by independent makers · PeerCraft`, desc: `Shop ${name.toLowerCase()} made by independent makers on PeerCraft. ${ps.length} items, bought directly from the maker.`,
    url, ld, body, hash: "#/c/" + g + (sub ? "/" + sub : "") };
}

export async function seoPage(env, url) {
  const parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent); // shop, p|s|c, ...
  const { items } = await listing(env);
  let m = null;
  if (parts[1] === "p" && parts[2]) {
    const p = items.find(x => x.id === parts[2]);
    if (p) {
      if (parts[3] !== slug(p.title)) return Response.redirect(`${url.origin}/shop/p/${p.id}/${slug(p.title)}`, 301);
      m = productPage(p, items);
    }
  } else if (parts[1] === "s" && parts[2]) m = storePage(parts[2], items);
  else if (parts[1] === "c" && parts[2]) m = categoryPage(parts[2], parts[3] || "", items);
  // A listing or shop that moved to its new address with a big update.
  if (!m && parts[2] && (parts[1] === "p" || parts[1] === "s")) {
    const to = parts[1] === "p" ? await carriedTo(env, parts[2]) : (await movedMap(env))[parts[2]];
    if (to) return Response.redirect(`${url.origin}/shop/${parts[1]}/${to}`, 301);
  }
  const html = await shell(env, url.origin);
  if (!m) {
    // Unknown or removed: still open the app (it may know newer items), but tell search engines.
    const hash = parts[1] === "p" ? "#/p/" + encodeURIComponent(parts[2] || "") : parts[1] === "s" ? "#/s/" + encodeURIComponent(parts[2] || "") : "#/";
    return page(html.replace("<head>", `<head><meta name="robots" content="noindex"><script>if(!location.hash)history.replaceState(null,"",location.pathname+${JSON.stringify(hash)})</script>`), 404);
  }
  return page(fill(html, m));
}

// The network's id, asked from the node at most once a minute.
let netDna = "", netAt = 0;
async function dnaNow(env) {
  if (!netDna || Date.now() - netAt > 60000) {
    const r = await fetch(new URL("/dna_hash", env.NODE_ORIGIN));
    if (r.ok) { netDna = (await r.text()).trim(); netAt = Date.now(); }
  }
  return netDna;
}
/** A listing's main photo. v = when the listing was last changed: with it, browsers keep the picture for a week. */
export async function productImage(env, id, v = "") {
  if (!env.NODE_ORIGIN || !/^uhCkk[A-Za-z0-9_-]+$/.test(id)) return new Response("Not found", { status: 404 });
  const ver = /^[1-9]\d{0,19}$/.test(v) ? v : "";
  const cache = caches.default;
  const key = new Request(`${SITE}/shop/img/${id}.jpg?v=${ver ? "3-" + ver : "2"}`);
  const hit = await cache.match(key);
  if (hit) return hit;
  const dna = await dnaNow(env);
  if (!dna) return new Response("Busy", { status: 503 });
  const payload = btoa(JSON.stringify(id)).replace(/\+/g, "-").replace(/\//g, "_");
  const r = await fetch(new URL(`/gw/${dna}/peercraft/marketplace/web_product_image?payload=${payload}`, env.NODE_ORIGIN));
  if (!r.ok) return new Response("Busy", { status: 503 });
  const data = String(await guardValue(env, "web_product_image", id, String(await r.json())));
  const mm = data.match(/^data:(image\/[a-z0-9.+-]+);base64,(.+)$/);
  const type = mm ? photoType(mm[1]) : "";
  if (!type) return new Response("Not found", { status: 404 });
  const bin = Uint8Array.from(atob(mm[2]), c => c.charCodeAt(0));
  const out = new Response(bin, { headers: { ...photoHeaders(type), "cache-control": `public, max-age=${ver ? 604800 : 3600}` } });
  await cache.put(key, out.clone());
  return out;
}

export async function sitemap(env) {
  const { items, at } = await listing(env);
  const day = new Date(at || Date.now()).toISOString().slice(0, 10);
  const u = (loc, pri, mod) => `<url><loc>${esc(loc)}</loc>${mod ? `<lastmod>${mod}</lastmod>` : ""}<priority>${pri}</priority></url>`;
  const rows = [
    u(SITE + "/", "1.0"), u(SITE + "/shop/", "0.9", day), u(SITE + "/start/", "0.8"), u(SITE + "/pricing/", "0.7"), u(SITE + "/faq/", "0.7"), u(SITE + "/help/", "0.6"), u(SITE + "/ideas/", "0.4"), u(SITE + "/roadmap/", "0.4"), u(SITE + "/terms/", "0.3"), u(SITE + "/privacy/", "0.3"), u(SITE + "/prohibited/", "0.3"),
  ];
  const groups = new Set(), subs = new Set(), stores = new Set();
  for (const p of items) {
    for (const g of Object.keys(GROUPS)) if (inGroup(p, g)) {
      groups.add(g);
      if (g !== "gifts") for (const t of p.tags || []) if (/^sub:[a-z0-9_]+$/.test(t) && t !== "sub:other") subs.add(g + "/" + t.slice(4));
    }
    stores.add(p.store.id);
  }
  groups.forEach(g => rows.push(u(`${SITE}/shop/c/${g}`, "0.8", day)));
  subs.forEach(s => rows.push(u(`${SITE}/shop/c/${s}`, "0.7", day)));
  stores.forEach(s => rows.push(u(`${SITE}/shop/s/${s}`, "0.7", day)));
  for (const p of items) {
    const mod = p.updated_at ? new Date(Math.floor(p.updated_at / 1000)).toISOString().slice(0, 10) : day;
    rows.push(u(`${SITE}/shop/p/${p.id}/${slug(p.title)}`, "0.6", mod));
  }
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.join("\n")}\n</urlset>\n`,
    { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600" } });
}
