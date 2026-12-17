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
export default {
  async fetch(request, env) {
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
      const res = await fetch(target, { headers: { accept: request.headers.get("accept") || "*/*" }, cf: { cacheTtl: 0 } });
      const out = new Response(res.body, res);
      out.headers.set("cache-control", "no-store");
      return out;
    }
    return env.ASSETS.fetch(request);
  },
};
