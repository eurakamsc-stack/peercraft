// The test site (test.peer-craft.com, wrangler env "test", TEST_SITE "1"): the same Worker code
// on its own test network, test node and storage. This file only adds what makes it a test:
//   - search engines are kept out (X-Robots-Tag noindex, robots.txt disallows everything);
//   - every page shows an orange "TEST" bar, so nobody mistakes it for the real shop;
//   - /sell/* goes to the test node (seller sign-in and Shop Manager in the browser, web/deploy/sellers/).
// On the real site (TEST_SITE unset) none of this runs.

const BAR = `<div style="position:sticky;top:0;z-index:2147483647;background:#e8590c;color:#fff;font:600 13px/1.4 system-ui,sans-serif;text-align:center;padding:6px 10px">TEST — PeerCraft test site. Nothing here is real: no real shops, orders or payments.</div>`;

export const isTest = env => env && env.TEST_SITE === "1";

export async function testSite(request, env, url, inner) {
  if (url.pathname === "/robots.txt")
    return new Response("User-agent: *\nDisallow: /\n", { headers: { "content-type": "text/plain", "x-robots-tag": "noindex" } });
  let res;
  if ((url.pathname === "/sell" || url.pathname.startsWith("/sell/"))) {
    if (!env.NODE_ORIGIN) return new Response("No test node", { status: 503 });
    const headers = new Headers(request.headers);
    headers.delete("host");
    try {
      res = await fetch(new URL(url.pathname + url.search, env.NODE_ORIGIN), {
        method: request.method, headers, body: ["GET", "HEAD"].includes(request.method) ? undefined : request.body, redirect: "manual",
      });
    } catch {
      res = new Response("The test node cannot be reached right now.", { status: 502, headers: { "content-type": "text/plain" } });
    }
  } else {
    res = await inner();
  }
  const out = new Response(res.body, res);
  out.headers.set("x-robots-tag", "noindex, nofollow");
  if ((out.headers.get("content-type") || "").includes("text/html"))
    return new HTMLRewriter().on("body", { element(e) { e.prepend(BAR, { html: true }); } }).transform(out);
  return out;
}
