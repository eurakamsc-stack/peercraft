// Website orders: any number of different buyers may buy from a shop at the same time (a busy
// day is never a reason to refuse a sale), but one visitor cannot flood a shop with orders.
//
// A "visitor" is the internet address the order comes from (IPv6: its /64 block, which is one
// home or one phone). Several real people can share one address (an office, a phone company),
// so the limits are far above what one person buys: a basket counts one order per item, and
// a basket holds at most 50 items.
//  - ORDER_BURST (Cloudflare rate limiting, wrangler.jsonc): 60 orders a minute per visitor and shop.
//  - D1 table order_counts: 100 orders an hour per visitor and shop.
// Only a hash of the address is kept, for at most two hours. If either check fails or is
// missing, the order goes through: a hiccup of ours must never cost a seller a sale.
export const PER_HOUR = 100;
let tableReady = false;

function visitorOf(request) {
  const ip = request.headers.get("cf-connecting-ip") || "";
  if (!ip.includes(":")) return ip;
  // IPv6: the first four groups (the /64 block), written out in full.
  const [head, tail = ""] = ip.split("::");
  const a = head ? head.split(":") : [], b = tail ? tail.split(":") : [];
  const groups = [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill("0"), ...b];
  return groups.slice(0, 4).map(g => g.padStart(4, "0")).join(":") + "::/64";
}
async function sha(text) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].slice(0, 16).map(b => b.toString(16).padStart(2, "0")).join("");
}
// The shop a product belongs to (the cached product page, else the node), or "".
async function shopOf(env, dna, productId) {
  try {
    const bytes = new TextEncoder().encode(JSON.stringify(productId));
    const payload = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_");
    const key = new Request(`https://peer-craft.com/__pc/shop-of/${dna}/${encodeURIComponent(productId)}`);
    const hit = await caches.default.match(key);
    if (hit) return await hit.text();
    const res = await fetch(new URL(`/gw/${dna}/peercraft/marketplace/web_get_product?payload=${encodeURIComponent(payload)}`, env.NODE_ORIGIN));
    if (!res.ok) return "";
    const page = await res.json();
    const shop = String(page?.product?.store?.id || "");
    if (shop) await caches.default.put(key, new Response(shop, { headers: { "cache-control": "public, max-age=86400" } }));
    return shop;
  } catch { return ""; }
}
function productOf(url) {
  try {
    const raw = url.searchParams.get("payload") || "";
    const input = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(raw.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0))));
    return String(input?.product_id || "");
  } catch { return ""; }
}

// null when the order may go on, else the response that tells the visitor to wait.
export async function orderLimit(env, request, url) {
  const visitor = visitorOf(request);
  const product = productOf(url);
  if (!visitor || !product) return null;
  const dna = url.pathname.split("/")[2] || "";
  const shop = (await shopOf(env, dna, product)) || "p:" + product;
  const who = await sha(`${visitor}|${shop}`);
  const wait = () => new Response(JSON.stringify({ error: "busy" }), {
    status: 429, headers: { "content-type": "application/json", "cache-control": "no-store", "retry-after": "600" } });
  try {
    if (env.ORDER_BURST && !(await env.ORDER_BURST.limit({ key: who })).success) return wait();
  } catch {}
  if (!env.VISITS) return null;
  try {
    if (!tableReady) {
      await env.VISITS.prepare("CREATE TABLE IF NOT EXISTS order_counts (k TEXT PRIMARY KEY, hour INTEGER NOT NULL, n INTEGER NOT NULL)").run();
      tableReady = true;
    }
    const hour = Math.floor(Date.now() / 3_600_000);
    const row = await env.VISITS.prepare("INSERT INTO order_counts (k, hour, n) VALUES (?1, ?2, 1) ON CONFLICT(k) DO UPDATE SET n = n + 1 RETURNING n")
      .bind(`${hour}|${who}`, hour).first();
    if (row && row.n > PER_HOUR) return wait();
  } catch {}
  return null;
}
// Hourly (cron): forget counts older than the last hour.
export async function forgetOrderCounts(env) {
  if (!env.VISITS || !tableReady) {
    try { await env.VISITS?.prepare("CREATE TABLE IF NOT EXISTS order_counts (k TEXT PRIMARY KEY, hour INTEGER NOT NULL, n INTEGER NOT NULL)").run(); tableReady = true; } catch { return; }
  }
  await env.VISITS.prepare("DELETE FROM order_counts WHERE hour < ?1").bind(Math.floor(Date.now() / 3_600_000) - 1).run();
}
