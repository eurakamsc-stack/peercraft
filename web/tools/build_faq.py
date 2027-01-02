#!/usr/bin/env python3
"""Build web/public/faq/index.html from faq_*.json (10 languages).
Edit the JSON files, then run: python3 web/tools/build_faq.py"""
import glob, json, os
HERE = os.path.dirname(os.path.abspath(__file__))
L = {}
for f in sorted(glob.glob(os.path.join(HERE, "faq_*.json"))):
    L.update(json.load(open(f, encoding="utf-8")))
# Technology tab (tabTech + tech) per language, merged into each language.
for l, v in json.load(open(os.path.join(HERE, "tech_faq.json"), encoding="utf-8")).items():
    L[l].update(v)
data = json.dumps(L, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
en = L["en"]
page = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Questions and answers · PeerCraft</title>
<meta name="description" content="__LEAD__">
<link rel="icon" href="/brand/peercraft-logo-black.svg" type="image/svg+xml"><link rel="canonical" href="https://peer-craft.com/faq/">
<meta property="og:type" content="website"><meta property="og:site_name" content="PeerCraft"><meta property="og:title" content="PeerCraft: questions and answers"><meta property="og:description" content="__LEAD__"><meta property="og:url" content="https://peer-craft.com/faq/"><meta property="og:image" content="https://peer-craft.com/img/og.jpg"><meta name="twitter:card" content="summary_large_image">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@400;500;600;800&display=swap">
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:"Inter Tight",system-ui,sans-serif;background:#111;color:#ececec;-webkit-font-smoothing:antialiased;overflow-x:hidden}
a{color:inherit}img{display:block;max-width:100%}
:focus-visible{outline:2px solid #ff3d7f;outline-offset:3px}
.mono{font-family:ui-monospace,"SF Mono",Menlo,monospace;font-size:12px;letter-spacing:.12em;text-transform:uppercase}
.head{background:#fff;color:#111;padding-bottom:56px}
select{font:inherit;font-size:14px;border:1px solid #d6d6d6;border-radius:99px;padding:7px 14px;background:#fff;color:#111}
.strip{display:grid;grid-template-columns:repeat(10,1fr);gap:14px;padding:8px 3.4vw 0}
.tile{aspect-ratio:1;border-radius:10px;overflow:hidden;opacity:0;transform:scale(.96);animation:in .7s cubic-bezier(.2,.7,.2,1) forwards;animation-delay:var(--d,0ms)}
@keyframes in{to{opacity:1;transform:none}}
.tile img{width:100%;height:100%;object-fit:cover}
.empty{background:#2b2b2d}.gap{animation:none}
.card{background:#ff5b1f;color:#fff;padding:14px 16px;display:flex;flex-direction:column;justify-content:space-between}
.card b{font-weight:800;font-size:clamp(34px,4.4vw,72px);letter-spacing:-.04em;line-height:.9}
.hero{display:flex;justify-content:space-between;align-items:flex-end;gap:30px;padding:48px 3.4vw 0}
.hero h1{font-weight:600;font-size:clamp(40px,5.6vw,88px);line-height:.98;letter-spacing:-.045em;max-width:12ch}
.hero p{max-width:40ch;color:#6b6b6b;font-size:18px;line-height:1.5}
/* big switch */
.switch{display:grid;grid-template-columns:1fr 1fr 1fr;gap:14px;padding:0 3.4vw;margin-top:-1px;background:#fff}
.switch button{font:inherit;text-align:left;border:0;cursor:pointer;border-radius:22px 22px 0 0;padding:26px 30px 30px;background:#efefec;color:#6b6b6b;transition:background .2s,color .2s}
.switch button .mono{display:block;margin-bottom:10px}
.switch button b{display:block;font-weight:800;font-size:clamp(20px,3.4vw,56px);overflow-wrap:break-word;hyphens:auto;letter-spacing:-.045em;line-height:.95;text-transform:uppercase}
.switch button:hover{color:#111}
.switch button[aria-selected=true]{background:#111;color:#ececec}
.switch button[aria-selected=true] .mono{color:#ff5b1f}
/* body */
.panel{padding:clamp(48px,6vw,90px) 3.4vw clamp(60px,8vw,120px)}
.group{display:grid;grid-template-columns:minmax(260px,1fr) 2fr;gap:clamp(24px,4vw,70px);padding:clamp(36px,4vw,56px) 0;border-top:1px solid #2a2a2a}
.group:first-child{border-top:0;padding-top:0}
.gh{position:sticky;top:24px;align-self:start}
.gh .n{display:block;font-weight:800;font-size:clamp(64px,8vw,120px);letter-spacing:-.05em;line-height:1;color:#ff5b1f}
.gh h2{font-weight:800;font-size:clamp(26px,2.8vw,44px);letter-spacing:-.04em;line-height:1;text-transform:uppercase;margin-top:12px}
.qs{display:flex;flex-direction:column;gap:12px}
details{background:#1b1b1d;border-radius:20px;transition:background .2s}
details:hover{background:#222225}
details[open]{background:#fff;color:#111}
summary{list-style:none;cursor:pointer;display:flex;justify-content:space-between;align-items:center;gap:20px;padding:24px 26px;font-weight:600;font-size:clamp(18px,1.6vw,23px);letter-spacing:-.02em;line-height:1.25}
summary::-webkit-details-marker{display:none}
summary::after{content:"+";flex:none;display:grid;place-items:center;width:40px;height:40px;border-radius:50%;background:#2b2b2d;color:#fff;font-weight:500;font-size:22px;transition:transform .25s,background .2s}
details[open] summary::after{transform:rotate(45deg);background:#ff5b1f}
details p{padding:0 26px 26px;color:#444;font-size:17px;line-height:1.6;max-width:72ch}
.cta{background:#ff5b1f;color:#111;padding:clamp(60px,8vw,110px) 3.4vw;display:flex;justify-content:space-between;align-items:flex-end;gap:30px;flex-wrap:wrap}
.cta b{font-weight:800;font-size:clamp(40px,7vw,110px);letter-spacing:-.045em;line-height:.92;text-transform:uppercase;max-width:12ch}
.btn{display:inline-block;border-radius:99px;padding:16px 28px;font-weight:600;font-size:16px;text-decoration:none;background:#111;color:#fff}
footer{padding:60px 3.4vw 26px;overflow:hidden}
footer .big{font-weight:800;font-size:clamp(40px,min(15.4vw,calc((100vw - 60px)/6)),270px);letter-spacing:.03em;line-height:.8;text-transform:uppercase;white-space:nowrap;text-align:center;padding-left:.03em}footer .big .bp{color:#fff}footer .big .bc{color:#ff5b1f}
.foot{display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-top:26px;font-size:14px;color:#777}.foot .fg{display:contents}.foot .fg>b{display:none}@media (max-width:560px){.foot{display:grid;grid-template-columns:1fr 1fr;gap:22px 18px;justify-content:start;font-size:14px}.foot .fg{display:block}.foot .fg>b{display:block;font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#ff5b1f;margin-bottom:8px;font-weight:600}.foot .fg a{display:block;padding:3px 0}.foot>span{grid-row:2;font-size:12px;color:#666;border-top:1px solid #2a2a2a;padding-top:14px}.foot>span:last-child{text-align:right}}.foot a{text-decoration:none}
@media (max-width:1000px){.strip{grid-template-columns:repeat(5,1fr)}.strip .x{display:none}.hero{flex-direction:column;align-items:flex-start}.group{grid-template-columns:1fr}.gh{position:static}}
@media (max-width:560px){.strip,.hero,.switch,.panel,.cta,footer{padding-left:18px;padding-right:18px}.strip{gap:8px}.card .mono{display:none}.card{justify-content:center}.switch{gap:8px}.switch button{padding:18px 16px 22px;border-radius:16px 16px 0 0}.switch .mono{display:none}.switch button b{font-size:16px;line-height:1.05}summary{padding:18px}details p{padding:0 18px 20px}}
@media (prefers-reduced-motion:reduce){.tile{animation:none;opacity:1;transform:none}}
</style>
</head>
<body>
<div class="head">
<header id="pchead"></header>
<div class="strip" aria-hidden="true">
<span class="tile" style="--d:0ms"><img src="/img/necklace.jpg" alt=""></span>
<span class="tile empty" style="--d:90ms"></span>
<span class="tile card" style="--d:160ms"><span class="mono">FAQ</span><b>?</b></span>
<span class="tile gap"></span>
<span class="tile" style="--d:240ms"><img src="/img/bowl.jpg" alt=""></span>
<span class="tile empty x" style="--d:300ms"></span>
<span class="tile x" style="--d:360ms"><img src="/img/earrings.jpg" alt=""></span>
<span class="tile gap x"></span>
<span class="tile empty x" style="--d:420ms"></span>
<span class="tile x" style="--d:480ms"><img src="/img/yarn.jpg" alt=""></span>
</div>
<div class="hero"><h1 id="h1">__TITLE__</h1><p id="lead">__LEAD__</p></div>
</div>
<div class="switch" role="tablist"><button role="tab" id="tb-buy" aria-controls="buy" aria-selected="true"><span class="mono">01</span><b></b></button><button role="tab" id="tb-sell" aria-controls="sell" aria-selected="false"><span class="mono">02</span><b></b></button><button role="tab" id="tb-tech" aria-controls="tech" aria-selected="false"><span class="mono">03</span><b></b></button></div>
<main>
<div id="buy" class="panel" role="tabpanel"></div>
<div id="sell" class="panel" role="tabpanel" hidden></div>
<div id="tech" class="panel" role="tabpanel" hidden></div>
</main>
<div class="cta"><b id="ctaB"></b><a class="btn" id="ctaA"></a></div>
<footer><div class="big" style="padding:0"><img src="/brand/peercraft-logo.svg" alt="Peer Craft" width="1030" height="325" loading="lazy" style="display:block;width:102.79%;max-width:none;height:auto;margin:-1.9% 0 -1.6% -1.65%"></div><div class="foot"><span>Built on Holochain</span><div class="fg"><b>Shop</b><a href="/help/" id="helpA">Help</a><a href="/ideas/">Ideas</a><a href="/roadmap/">Roadmap</a><a href="/contact/">Contact us</a></div><div class="fg"><b>Rules</b><a href="/terms/">Terms</a><a href="/privacy/">Privacy</a><a href="/prohibited/">Banned items</a></div><span>© 2026 PeerCraft</span></div></footer>
<script src="/nav.js"></script>
<script>
const F=__DATA__;
const SHOP={en:"Browse the shop",tr:"Mağazaya göz at",de:"Zum Shop",fr:"Voir la boutique",es:"Ver la tienda",it:"Sfoglia il negozio",pt:"Ver a loja",nl:"Naar de winkel",pl:"Przeglądaj sklep",ja:"ショップを見る"};
const HELP={en:"Help",tr:"Yardım",de:"Hilfe",fr:"Aide",es:"Ayuda",it:"Aiuto",pt:"Ajuda",nl:"Hulp",pl:"Pomoc",ja:"ヘルプ"};
const APP={en:"Become a founding seller",tr:"Kurucu satıcı ol",de:"Gründungsverkäufer werden",fr:"Devenir vendeur fondateur",es:"Hazte vendedor fundador",it:"Diventa venditore fondatore",pt:"Seja um vendedor fundador",nl:"Word oprichtende verkoper",pl:"Zostań sprzedawcą-założycielem",ja:"創業セラーになる"};
const HASH={buy:"#buyers",sell:"#sellers",tech:"#technology"};
const sideOf=h=>h==="#sellers"?"sell":h==="#technology"?"tech":"buy";
let side=sideOf(location.hash),lang="en";
function cta(){const a=document.getElementById("ctaA");
const t=F[lang]||F.en;document.getElementById("ctaB").textContent=side==="sell"?t.tabSell:side==="tech"?t.tabTech:t.tabBuy;
if(side!=="buy"){a.href="#founders";a.textContent=APP[lang]||APP.en}else{a.href="/shop/";a.textContent=SHOP[lang]||SHOP.en}document.getElementById("helpA").textContent=HELP[lang]||HELP.en}
function show(s){side=s;for(const k of["buy","sell","tech"]){document.getElementById(k).hidden=k!==s;document.getElementById("tb-"+k).setAttribute("aria-selected",k===s)}
history.replaceState(null,"",HASH[s]);cta()}
function fill(el,groups){el.replaceChildren(...groups.map((g,i)=>{const sec=document.createElement("section");sec.className="group";
const gh=document.createElement("div");gh.className="gh";const n=document.createElement("span");n.className="n";n.textContent=String(i+1).padStart(2,"0");
const h=document.createElement("h2");h.textContent=g.h;gh.append(n,h);const qs=document.createElement("div");qs.className="qs";
for(const [q,a] of g.qa){const d=document.createElement("details"),su=document.createElement("summary"),p=document.createElement("p");su.textContent=q;p.textContent=a;d.append(su,p);qs.append(d)}
sec.append(gh,qs);return sec}))}
function set(l){lang=F[l]?l:"en";const t=F[lang];document.documentElement.lang=lang;
document.getElementById("h1").textContent=t.title;document.getElementById("lead").textContent=t.lead;
document.querySelector("#tb-buy b").textContent=t.tabBuy;document.querySelector("#tb-sell b").textContent=t.tabSell;document.querySelector("#tb-tech b").textContent=t.tabTech;
fill(document.getElementById("buy"),t.buy);fill(document.getElementById("sell"),t.sell);fill(document.getElementById("tech"),t.tech);document.title=t.title+" · PeerCraft";cta()}
document.getElementById("tb-buy").onclick=()=>show("buy");document.getElementById("tb-sell").onclick=()=>show("sell");document.getElementById("tb-tech").onclick=()=>show("tech");
window.addEventListener("hashchange",()=>show(sideOf(location.hash)));
pcHeader(document.getElementById("pchead"),"m5",set);show(side);
</script>
<script src="/founders.js" defer></script>
<script src="/social.js" defer></script>
<script src="/visit.js" defer></script>
</body>
</html>
"""
import html
page = (page.replace("__TITLE__", html.escape(en["title"]))
            .replace("__LEAD__", html.escape(en["lead"]))
            .replace("__DATA__", data))
out = os.path.join(HERE, "..", "public", "faq", "index.html")
os.makedirs(os.path.dirname(out), exist_ok=True)
open(out, "w", encoding="utf-8").write(page)
print("wrote", os.path.normpath(out), len(page), "bytes")
