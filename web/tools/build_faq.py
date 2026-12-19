#!/usr/bin/env python3
"""Build web/public/faq/index.html from faq_*.json (10 languages).
Edit the JSON files, then run: python3 web/tools/build_faq.py"""
import glob, json, os
HERE = os.path.dirname(os.path.abspath(__file__))
L = {}
for f in sorted(glob.glob(os.path.join(HERE, "faq_*.json"))):
    L.update(json.load(open(f, encoding="utf-8")))
data = json.dumps(L, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
en = L["en"]
page = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Questions and answers · PeerCraft</title>
<meta name="description" content="__LEAD__">
<link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="canonical" href="https://peer-craft.com/faq/">
<meta property="og:type" content="website"><meta property="og:site_name" content="PeerCraft"><meta property="og:title" content="PeerCraft: questions and answers"><meta property="og:description" content="__LEAD__"><meta property="og:url" content="https://peer-craft.com/faq/"><meta property="og:image" content="https://peer-craft.com/img/og.jpg"><meta name="twitter:card" content="summary_large_image">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@400;500;600&display=swap">
<style>
:root{--ink:#111;--soft:#5f5f5f;--line:#e6e6e3;--card:#f2f1ee;--brand:#ff5b1f}
*{box-sizing:border-box}
body{margin:0;background:#fff;color:var(--ink);font:17px/1.6 "Inter Tight",system-ui,sans-serif;-webkit-font-smoothing:antialiased}
a{color:inherit}
:focus-visible{outline:3px solid #1f3fbf;outline-offset:2px}
header{border-bottom:1px solid var(--line)}
.logo{text-decoration:none;font-weight:600;font-size:24px;letter-spacing:-.04em}.logo span{color:var(--brand)}
select{font:inherit;font-size:14px;border:1px solid #d6d6d6;border-radius:99px;padding:8px 12px;background:#fff}
main{max-width:880px;margin:0 auto;padding:56px max(16px,2.4vw) 80px}
h1{font-weight:600;font-size:clamp(36px,5vw,60px);letter-spacing:-.04em;line-height:1;margin:0 0 16px}
.lead{color:var(--soft);max-width:60ch;margin:0 0 32px}
.tabs{display:inline-flex;gap:4px;background:var(--card);border-radius:99px;padding:4px;margin-bottom:40px}
.tabs button{font:inherit;font-weight:500;border:0;background:none;padding:10px 22px;border-radius:99px;cursor:pointer;color:var(--soft)}
.tabs button[aria-selected=true]{background:#111;color:#fff}
section{margin-bottom:44px}
h2{font-weight:600;font-size:26px;letter-spacing:-.03em;margin:0 0 10px}
details{border-bottom:1px solid var(--line)}
summary{list-style:none;cursor:pointer;padding:18px 40px 18px 0;font-weight:500;font-size:18px;position:relative}
summary::-webkit-details-marker{display:none}
summary::after{content:"+";position:absolute;right:6px;top:14px;font-size:26px;font-weight:400;color:var(--soft);transition:transform .2s}
details[open] summary::after{transform:rotate(45deg)}
details p{margin:0 0 20px;color:#333;max-width:66ch}
.more{background:var(--card);border-radius:16px;padding:18px 22px}
@media (max-width:560px){.tabs{display:flex}.tabs button{flex:1;padding:10px 8px}}
</style>
</head>
<body>
<header id="pchead"></header>
<main>
  <h1 id="h1">__TITLE__</h1>
  <p class="lead" id="lead">__LEAD__</p>
  <div class="tabs" role="tablist"><button role="tab" id="tb-buy" aria-controls="buy" aria-selected="true"></button><button role="tab" id="tb-sell" aria-controls="sell" aria-selected="false"></button></div>
  <div id="buy" role="tabpanel"></div>
  <div id="sell" role="tabpanel" hidden></div>
</main>
<script src="/nav.js"></script>
<script>
const F=__DATA__;
let side=location.hash==="#sellers"?"sell":"buy";
function show(s){side=s;for(const k of["buy","sell"]){document.getElementById(k).hidden=k!==s;document.getElementById("tb-"+k).setAttribute("aria-selected",k===s)}
history.replaceState(null,"",s==="sell"?"#sellers":"#buyers")}
function fill(el,groups){el.replaceChildren(...groups.map(g=>{const sec=document.createElement("section"),h=document.createElement("h2");h.textContent=g.h;sec.append(h);
for(const [q,a] of g.qa){const d=document.createElement("details"),su=document.createElement("summary"),p=document.createElement("p");su.textContent=q;p.textContent=a;d.append(su,p);sec.append(d)}return sec}))}
function set(l){const t=F[l]||F.en;document.documentElement.lang=F[l]?l:"en";
document.getElementById("h1").textContent=t.title;document.getElementById("lead").textContent=t.lead;
document.getElementById("tb-buy").textContent=t.tabBuy;document.getElementById("tb-sell").textContent=t.tabSell;
fill(document.getElementById("buy"),t.buy);fill(document.getElementById("sell"),t.sell);document.title=t.title+" · PeerCraft"}
document.getElementById("tb-buy").onclick=()=>show("buy");document.getElementById("tb-sell").onclick=()=>show("sell");
window.addEventListener("hashchange",()=>show(location.hash==="#sellers"?"sell":"buy"));
pcHeader(document.getElementById("pchead"),"m5",set);show(side);
</script>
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
