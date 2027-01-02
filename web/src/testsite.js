// The test site (test.peer-craft.com, wrangler env "test", TEST_SITE "1"): the same Worker code
// on its own test network, test node and storage. This file only adds what makes it a test:
//   - search engines are kept out (X-Robots-Tag noindex, robots.txt disallows everything);
//   - every page shows an orange "TEST" bar, so nobody mistakes it for the real shop;
//   - the browser shop's screens come with this Worker (public/sell/, made by web/tools/build_sell.sh
//     on every deploy), so a change shows here without a new server image; /sell/api/* and anything
//     missing here still go to the seller service;
//   - the browser shop (/sell/*) and the two doors on /start/ are always open here (src/sell.js).
// On the real site (TEST_SITE unset) none of this runs.
import { isSell, sellProxy } from "./sell.js";

/** A screen file of the browser shop, or null when this deploy has none (then the node answers). */
export async function sellPage(request, env, url) {
  if (!["GET", "HEAD"].includes(request.method) || /^\/sell\/+api(\/|$)/i.test(url.pathname) || url.pathname.includes("%")) return null;
  const file = /\.[a-z0-9]+$/i.test(url.pathname);
  const res = await env.ASSETS.fetch(new Request(new URL(file ? url.pathname : "/sell/", url), { method: request.method })).catch(() => null);
  if (!res || !res.ok) return null;
  const out = new Response(res.body, res);
  out.headers.set("cache-control", url.pathname.startsWith("/sell/assets/") ? "public, max-age=31536000, immutable" : "no-cache");
  out.headers.set("x-content-type-options", "nosniff");
  out.headers.set("referrer-policy", "same-origin");
  out.headers.set("x-frame-options", "DENY");
  return out;
}

const BAR = `<div style="position:relative;z-index:30;background:#e8590c;color:#fff;font:600 13px/1.4 system-ui,sans-serif;text-align:center;padding:6px 10px">TEST — PeerCraft test site. Nothing here is real: no real shops, orders or payments.</div>`;

export const isTest = env => env && env.TEST_SITE === "1";

// Tables that were made by hand in the real site's database: the test database gets the same
// ones by itself, once per start.
const TABLES = [
  "shopviews (day TEXT NOT NULL, store TEXT NOT NULL, product TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL, source TEXT NOT NULL DEFAULT '', n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (store, day, kind, product, source)) WITHOUT ROWID",
  "visits (day TEXT NOT NULL, country TEXT NOT NULL, source TEXT NOT NULL, page TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, country, source, page)) WITHOUT ROWID",
  "contact (id TEXT PRIMARY KEY, at INTEGER NOT NULL, day TEXT NOT NULL, ip TEXT NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL, topic TEXT NOT NULL, lang TEXT NOT NULL, src TEXT NOT NULL DEFAULT '', text TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new')",
  "ideas (id TEXT PRIMARY KEY, at INTEGER NOT NULL, day TEXT NOT NULL, who TEXT NOT NULL, lang TEXT NOT NULL, text TEXT NOT NULL, email TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'new')",
  "helpme (id TEXT PRIMARY KEY, at INTEGER NOT NULL, day TEXT NOT NULL, email TEXT NOT NULL UNIQUE, lang TEXT NOT NULL, country TEXT NOT NULL DEFAULT '', os TEXT NOT NULL DEFAULT '', who TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'new')",
];
let tablesReady = null;
const testTables = env => (tablesReady ??= env.VISITS.batch(TABLES.map(t => env.VISITS.prepare("CREATE TABLE IF NOT EXISTS " + t))).catch(() => { tablesReady = null; }));

export async function testSite(request, env, url, inner) {
  if (env.VISITS && request.method === "POST" && url.pathname.startsWith("/api/")) await testTables(env);
  if (url.pathname === "/robots.txt")
    return new Response("User-agent: *\nDisallow: /\n", { headers: { "content-type": "text/plain", "x-robots-tag": "noindex" } });
  const res = isSell(url) ? (await sellPage(request, env, url)) ?? await sellProxy(request, env, url) : await inner();
  const out = new Response(res.body, res);
  out.headers.set("x-robots-tag", "noindex, nofollow");
  if ((out.headers.get("content-type") || "").includes("text/html")) {
    return new HTMLRewriter().on("body", { element(e) { e.prepend(BAR, { html: true }); } }).transform(out);
  }
  return out;
}
