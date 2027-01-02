// The test site (test.peer-craft.com, wrangler env "test", TEST_SITE "1"): the same Worker code
// on its own test network, test node and storage. This file only adds what makes it a test:
//   - search engines are kept out (X-Robots-Tag noindex, robots.txt disallows everything);
//   - every page shows an orange "TEST" bar, so nobody mistakes it for the real shop;
//   - /sell/* goes to the test node (seller sign-in and Shop Manager in the browser, web/deploy/sellers/);
//   - "Open your shop" (/start/) offers two doors: shop in the browser, or download the app.
// On the real site (TEST_SITE unset) none of this runs.

const BAR = `<div style="position:sticky;top:0;z-index:2147483647;background:#e8590c;color:#fff;font:600 13px/1.4 system-ui,sans-serif;text-align:center;padding:6px 10px">TEST — PeerCraft test site. Nothing here is real: no real shops, orders or payments.</div>`;

// Prices by number of listings on the website (examples): the app as on /pricing/ (TIERS in members.js),
// the browser $4.99 more a step, because the shop runs on our server.
// Two doors on /start/, above the download section. The seller chooses; both stay open.
const DOORS = `<section id="doors" style="padding-top:0"><style>
#doors .dd{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px;margin:8px 0 28px}
#doors .door{border:1px solid #e6e6e3;border-radius:16px;padding:20px;display:grid;gap:8px;align-content:start}
#doors .door h3{margin:0;font-size:19px}#doors .door p{margin:0;color:#6b6b6b;font-size:15px;line-height:1.45}
#doors .door a{justify-self:start;margin-top:6px}
#doors .fit{color:inherit!important;font-weight:600}#doors .pr{font-size:26px;font-weight:800;color:inherit!important}#doors .pr small{font-size:14px;font-weight:600;opacity:.7}
#doors .tr{margin:0;padding:0;list-style:none;font-size:14px;line-height:1.7}#doors .tr li{display:flex;justify-content:space-between;max-width:260px;color:inherit}
#doors .note{margin:-14px 0 28px;font-size:14px;opacity:.75}</style>
<h2 data-d="h">Two ways to open your shop</h2><div class="dd">
<div class="door"><h3 data-d="bh">In your browser</h3><p class="fit" data-d="bf">Best if you want to start in two minutes, use more than one computer, or don't want to install anything.</p><div class="pr">$9.99<small data-d="mo"> / month</small></div><ul class="tr"><li><span data-d="t1">Up to 100 listings</span><b>$9.99</b></li><li><span data-d="t2">Up to 500 listings</span><b>$14.99</b></li><li><span data-d="t3">Up to 1,000 listings</span><b>$24.99</b></li></ul><p data-d="bp">No download. Sign in with your e-mail and start. We keep your shop's key on our server until Holochain's browser tools are ready; you can move to the app at any time.</p><a class="btn w" href="/sell/" data-d="bb">Open in the browser</a></div>
<div class="door"><h3 data-d="ah">With the desktop app</h3><p class="fit" data-d="af">Best if you want your shop's key on your own computer and the lowest price. Windows, Mac or Linux.</p><div class="pr">$5<small data-d="mo2"> / month</small></div><ul class="tr"><li><span data-d="u1">Up to 100 listings</span><b>$5</b></li><li><span data-d="u2">Up to 500 listings</span><b>$10</b></li><li><span data-d="u3">Up to 1,000 listings</span><b>$20</b></li></ul><p data-d="ap">Install PeerCraft on your computer. Your shop's key stays with you, on your own computer.</p><a class="btn o2" href="#install" data-d="ab">Download the app</a></div>
</div><p class="note" data-d="nt">First 100 sellers: free for life, up to 500 listings on the website, whichever way you choose. 0% commission on every sale. Prices on the test site are examples, not final.</p><script>(function(){var T={t1:"100 ürüne kadar",t2:"500 ürüne kadar",t3:"1.000 ürüne kadar",u1:"100 ürüne kadar",u2:"500 ürüne kadar",u3:"1.000 ürüne kadar",h:"Dükkânını açmanın iki yolu",bh:"Tarayıcıda",bp:"İndirme yok. E-postanla gir ve başla. Holochain'in tarayıcı araçları hazır olana kadar dükkânının anahtarını sunucumuzda saklarız; istediğin zaman uygulamaya geçebilirsin.",bb:"Tarayıcıda aç",ah:"Masaüstü uygulamayla",ap:"PeerCraft'ı bilgisayarına kur. Dükkânının anahtarı sende, kendi bilgisayarında kalır.",ab:"Uygulamayı indir",bf:"Şunu istiyorsan: iki dakikada başlamak, birden fazla bilgisayar kullanmak ya da hiçbir şey kurmamak.",af:"Şunu istiyorsan: dükkânının anahtarı kendi bilgisayarında olsun ve en düşük fiyat. Windows, Mac ya da Linux.",mo:" / ay",mo2:" / ay",nt:"İlk 100 satıcı: hangi yolu seçerse seçsin, sitede 500 ürüne kadar ömür boyu ücretsiz. Hiçbir satıştan komisyon yok. Deneme sitesindeki fiyatlar örnektir, kesin değildir."},E={};
document.querySelectorAll("#doors [data-d]").forEach(function(e){E[e.dataset.d]=e.textContent});
function paint(){var tr=document.documentElement.lang==="tr";document.querySelectorAll("#doors [data-d]").forEach(function(e){e.textContent=(tr?T:E)[e.dataset.d]})}
new MutationObserver(paint).observe(document.documentElement,{attributes:true,attributeFilter:["lang"]});paint();})()</script></section>`;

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
  if ((out.headers.get("content-type") || "").includes("text/html")) {
    let rw = new HTMLRewriter().on("body", { element(e) { e.prepend(BAR, { html: true }); } });
    if (url.pathname === "/start/" || url.pathname === "/start") rw = rw.on("section#install", { element(e) { e.before(DOORS, { html: true }); } });
    return rw.transform(out);
  }
  return out;
}
