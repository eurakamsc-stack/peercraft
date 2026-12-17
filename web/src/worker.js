// Serves the static site. Code runs only for:
//  /cc          tells the page which country the visitor is in (language).
//  /gw/*, /api-health, /dna_hash
//               forwarded to the always-on PeerCraft node when NODE_ORIGIN is set
//               (for example https://node.peer-craft.com). Without it the shop
//               page shows its sample products.
const NODE_PATHS = ["/api-health", "/dna_hash"];
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/cc") {
      return new Response(JSON.stringify({ c: request.cf?.country || "" }), {
        headers: { "content-type": "application/json", "cache-control": "no-store" },
      });
    }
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
