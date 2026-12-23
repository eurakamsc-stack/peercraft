// A shop's listings as a product list that Facebook / Instagram shops, Google Merchant Center and
// Pinterest catalogs can read by themselves (RSS 2.0 with Google's "g:" fields):
//   GET /shop/feed/<store id>.xml     (the seller finds this link in the app, Marketing > Social media)
import { listing, slug } from "./seo.js";
import { movedMap } from "./shopmove.js";

const SITE = "https://peer-craft.com";
const ID = /^[A-Za-z0-9_-]{20,120}$/;
// Characters XML does not allow are dropped.
const x = s => String(s ?? "").replace(/[^\t\n\r\x20-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const tag = (k, v) => (v ? `<g:${k}>${x(v)}</g:${k}>` : "");

export async function productFeed(env, name) {
  const id = name.replace(/\.xml$/, "");
  if (!env.MEMBERS || !ID.test(id)) return new Response("Not found", { status: 404 });
  // A shop that got a new address with a big update keeps its old link.
  const to = (await movedMap(env))[id];
  if (to) return Response.redirect(`${SITE}/shop/feed/${to}.xml`, 301);
  const { items } = await listing(env);
  const mine = items.filter(p => p.store.id === id && p.price_fiat && p.photos);
  const st = (mine[0] || items.find(p => p.store.id === id) || {}).store;
  if (!st) return new Response("Not found", { status: 404 });
  // One feed for every country: a sale for some countries only is left out.
  const pct = st.sale_percent && !(st.sale_from > Date.now()) && !(st.sale_until && Date.now() > st.sale_until) && !(st.sale_countries || []).length ? st.sale_percent : 0;
  const cur = st.currency || "USD";
  const rows = mine.map(p => `<item>${tag("id", p.id.slice(-50))}${tag("title", String(p.title).slice(0, 150))}${tag("description", String(p.description || p.title).slice(0, 5000))}
${tag("link", `${SITE}/shop/p/${p.id}/${slug(p.title)}`)}${tag("image_link", `${SITE}/shop/img/${p.id}.jpg`)}${tag("price", `${Number(p.price_fiat).toFixed(2)} ${cur}`)}${pct ? tag("sale_price", `${(Math.round(Number(p.price_fiat) * (100 - pct)) / 100).toFixed(2)} ${cur}`) : ""}
${tag("availability", p.in_stock === false || st.vacation ? "out_of_stock" : "in_stock")}${tag("condition", p.category === "vintage" ? "used" : "new")}${tag("brand", st.name)}${tag("identifier_exists", "no")}</item>`);
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title>${x(st.name)}</title><link>${SITE}/shop/s/${x(id)}</link><description>${x(st.tagline || st.name)}</description>
${rows.join("\n")}
</channel></rss>`, { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600", "x-robots-tag": "noindex" } });
}
