// The test site (test.peer-craft.com, wrangler env "test", TEST_SITE "1"): the same Worker code
// on its own test network, test node and storage. This file only adds what makes it a test:
//   - search engines are kept out (X-Robots-Tag noindex, robots.txt disallows everything);
//   - every page shows an orange "TEST" bar, so nobody mistakes it for the real shop;
//   - the browser shop (/sell/*) and the two doors on /start/ are always open here (src/sell.js).
// On the real site (TEST_SITE unset) none of this runs.
import { isSell, sellProxy } from "./sell.js";

const BAR = `<div style="position:sticky;top:0;z-index:2147483647;background:#e8590c;color:#fff;font:600 13px/1.4 system-ui,sans-serif;text-align:center;padding:6px 10px">TEST — PeerCraft test site. Nothing here is real: no real shops, orders or payments.</div>`;

export const isTest = env => env && env.TEST_SITE === "1";

export async function testSite(request, env, url, inner) {
  if (url.pathname === "/robots.txt")
    return new Response("User-agent: *\nDisallow: /\n", { headers: { "content-type": "text/plain", "x-robots-tag": "noindex" } });
  const res = isSell(url) ? await sellProxy(request, env, url) : await inner();
  const out = new Response(res.body, res);
  out.headers.set("x-robots-tag", "noindex, nofollow");
  if ((out.headers.get("content-type") || "").includes("text/html")) {
    return new HTMLRewriter().on("body", { element(e) { e.prepend(BAR, { html: true }); } }).transform(out);
  }
  return out;
}
