// Serves the static site. Code runs only for:
//  /cc          tells the page which country the visitor is in (language).
//  /gw/*, /api-health, /dna_hash
//               forwarded to the always-on PeerCraft node when NODE_ORIGIN is set
//               (for example https://node.peer-craft.com). Without it the shop
//               page shows its sample products.
//  /download    sends the visitor to the installer for their computer from the
//               latest public GitHub release (falls back to the releases page).
const NODE_PATHS = ["/api-health", "/dna_hash"];
const REPO = "eurakamsc-stack/peercraft";

async function download(request) {
  const url = new URL(request.url);
  const ua = request.headers.get("user-agent") || "";
  const os = url.searchParams.get("os") ||
    (/Macintosh|Mac OS X/.test(ua) ? "mac" : /Linux|X11/.test(ua) && !/Android/.test(ua) ? "linux" : "win");
  const ext = { win: ".exe", mac: ".dmg", linux: ".AppImage" }[os] || ".exe";
  const fallback = `https://github.com/${REPO}/releases/latest`;
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: { "user-agent": "peercraft-site", accept: "application/vnd.github+json" },
      cf: { cacheTtl: 300, cacheEverything: true },
    });
    if (!res.ok) return Response.redirect(url.origin + "/#how", 302);
    const rel = await res.json();
    const asset = (rel.assets || []).find(a => a.name.endsWith(ext) && !a.name.endsWith(".blockmap"));
    return Response.redirect(asset ? asset.browser_download_url : fallback, 302);
  } catch {
    return Response.redirect(fallback, 302);
  }
}
// Image relay for the app's "Import from another marketplace": marketplace image
// servers often refuse direct downloads from the app (CORS). Only known image hosts.
const IMG_HOSTS = [/(^|\.)etsystatic\.com$/, /^cdn\.shopify\.com$/, /(^|\.)media-amazon\.com$/, /(^|\.)ssl-images-amazon\.com$/,
  /^public-files\.gumroad\.com$/, /(^|\.)gumroad\.com$/, /(^|\.)wp\.com$/, /(^|\.)squarespace-cdn\.com$/, /(^|\.)wixstatic\.com$/, /(^|\.)bigcartel\.com$/];
async function relayImage(url) {
  let u;
  try { u = new URL(url.searchParams.get("u") || ""); } catch { return new Response("Bad url", { status: 400 }); }
  if (u.protocol !== "https:" || !IMG_HOSTS.some(r => r.test(u.hostname))) return new Response("Host not allowed", { status: 403 });
  const res = await fetch(u.toString(), { cf: { cacheTtl: 86400 }, redirect: "follow" });
  const type = res.headers.get("content-type") || "";
  const len = Number(res.headers.get("content-length") || 0);
  if (!res.ok || !type.startsWith("image/") || len > 10 * 1024 * 1024) return new Response("Not an image", { status: 415 });
  return new Response(res.body, { headers: { "content-type": type, "access-control-allow-origin": "*", "cache-control": "public, max-age=86400" } });
}
// Public shop data (same for every visitor) is kept at Cloudflare's edge so pages open
// at once: the node takes several seconds to build the product list. A copy older than
// FRESH_MS is still served immediately and refreshed in the background.
// Orders, downloads and anything private are never cached.
const PUBLIC_FNS = ["web_list_products", "web_get_store", "web_product_photo", "web_store_banner"];
const FRESH_MS = 60_000;
async function fromNode(target, fn) {
  const res = await fetch(target, { headers: { accept: "application/json" }, cf: { cacheTtl: 0 } });
  if (!res.ok) return null;
  let body = await res.text();
  if (fn === "web_list_products") body = slimList(body);
  return new Response(body, { headers: { "content-type": res.headers.get("content-type") || "application/json",
    "cache-control": "public, max-age=86400", "x-pc-fetched": String(Date.now()) } });
}
// Each product carries its shop, logo included (often 10-20 KB): send each logo once.
// The shop page fills the others back in (fillLogos in shop/index.html).
function slimList(text) {
  try {
    const list = JSON.parse(text);
    if (!Array.isArray(list)) return text;
    const seen = new Set();
    for (const p of list) {
      const st = p && p.store;
      if (!st || !st.logo) continue;
      if (seen.has(st.id)) st.logo = ""; else seen.add(st.id);
    }
    return JSON.stringify(list);
  } catch { return text; }
}
async function cachedPublic(request, target, fn, ctx) {
  const cache = caches.default;
  const key = new Request(new URL(request.url).toString(), { method: "GET" });
  const hit = await cache.match(key);
  const refresh = async () => { const r = await fromNode(target, fn); if (r) await cache.put(key, r.clone()); return r; };
  let res = hit;
  if (hit) {
    const age = Date.now() - Number(hit.headers.get("x-pc-fetched") || 0);
    if (age > FRESH_MS) ctx.waitUntil(refresh().catch(() => {}));
  } else {
    res = await refresh();
    if (!res) return new Response("Node error", { status: 502, headers: { "cache-control": "no-store" } });
  }
  const out = new Response(res.body, res);
  out.headers.set("cache-control", "no-store");
  return out;
}
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/cc") {
      return new Response(JSON.stringify({ c: request.cf?.country || "" }), {
        headers: { "content-type": "application/json", "cache-control": "no-store" },
      });
    }
    if (url.pathname === "/download") return download(request);
    if (url.pathname === "/img" && request.method === "GET") return relayImage(url);
    if (url.pathname.startsWith("/gw/") || NODE_PATHS.includes(url.pathname)) {
      if (!env.NODE_ORIGIN) return new Response("No node yet", { status: 503 });
      if (request.method !== "GET") return new Response("Method not allowed", { status: 405 });
      const target = new URL(url.pathname + url.search, env.NODE_ORIGIN);
      const fn = url.pathname.split("/").pop();
      if (PUBLIC_FNS.includes(fn)) return cachedPublic(request, target, fn, ctx);
      const res = await fetch(target, { headers: { accept: request.headers.get("accept") || "*/*" }, cf: { cacheTtl: 0 } });
      const out = new Response(res.body, res);
      out.headers.set("cache-control", "no-store");
      return out;
    }
    return env.ASSETS.fetch(request);
  },
};
