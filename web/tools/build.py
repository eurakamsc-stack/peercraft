import re, json, sys
sys.path.insert(0, __import__('os').path.dirname(__file__))
from langs import L, NAMES
import menu as M
src=open(__import__('os').path.join(__import__('os').path.dirname(__file__), '..', 'public', 'valerina.html')).read()
style=re.search(r'<style>(.*?)</style>',src,re.S).group(1)
menu=src[src.index('<div class="menu"'):src.index('<main id="top">')]
import re as _re
menu=_re.sub(r'<div class="lang".*?</div>','<select id="langSel2" class="langsel dark" aria-label="Language"></select>',menu,count=1,flags=_re.S)
menu=_re.sub(r'<nav>.*?</nav>','<nav>'+M.phone('data-t')+'</nav>',menu,count=1,flags=_re.S)
sections=src[src.index('<section>'):src.index('</footer>')+len('</footer>')]
script=src[src.index('<script>')+8:src.index('// drifting images')]
imgs=['ring','vinyl','candle','book','necklace','mug','cards','earrings','yarn','font','bowl','sound','soap','plant','jug','play']
# 10x5 pattern: i=image e=empty tile .=gap c=card
pat=["i.ei.iie.i",
     ".ie.cii.ie",
     "eiii..ei.i",
     "ie.i.i.eii",
     ".e.ie.ie.e"]
cells=[];k=0
for r,row in enumerate(pat):
  for c,ch in enumerate(row):
    if ch=='i':
      n=imgs[k%16];k+=1
      cells.append(f'<a class="tile img" href="shop/" style="--d:{(r*10+c)*37%900}ms"><img src="img/{n}.jpg" alt=""></a>')
    elif ch=='e': cells.append(f'<span class="tile empty" style="--d:{(r*10+c)*53%900}ms"></span>')
    elif ch=='c': cells.append('<a class="tile card" href="#sellers" style="--d:0ms"><span class="live"><i></i><span data-t="cardTop">Now open</span></span><b data-t="cardT">Founding sellers</b><span class="until" data-t="cardB">Join before launch</span></a>')
    else: cells.append('<span class="tile gap"></span>')
grid='\n'.join(cells)
css=style+M.CSS+'''
body{background:#111;color:#ececec}
.langsel{font:inherit;font-size:14px;border:1px solid #d6d6d6;border-radius:99px;padding:7px 30px 7px 14px;background:#fff url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6'%3E%3Cpath d='M1 1l4 4 4-4' stroke='%23111' fill='none' stroke-width='1.5'/%3E%3C/svg%3E") no-repeat right 12px center;color:#111;appearance:none;cursor:pointer}
.langsel.dark{background-color:#000;color:#fff;border-color:#444;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6'%3E%3Cpath d='M1 1l4 4 4-4' stroke='%23fff' fill='none' stroke-width='1.5'/%3E%3C/svg%3E")}
.top .nav{margin-left:auto}
.top .nav{align-items:center}.top .nav .pc-l{color:#6b6b6b;font-size:clamp(15px,1.2vw,18px);border-bottom:2px solid transparent;padding-bottom:4px}
.head .top .nav .pc-l:first-child{color:#6b6b6b;border-bottom-color:transparent}.head .top .nav .pc-l:hover,.head .top .nav .pc-dd.open>.pc-l{color:#111}
.top .nav .pc-ddm a{font-size:16px;padding:10px 12px}
@media (max-width:1180px){.top .pc-cta{display:none}}
.menu .pc-mh{font-family:ui-monospace,"SF Mono",Menlo,monospace;font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:#8a8a8a;margin:26px 0 6px}
.menu nav a.pc-mcta{align-self:flex-start;background:#ff5b1f;color:#fff;opacity:1;font-size:18px;font-weight:600;letter-spacing:0;text-transform:none;border-radius:99px;padding:12px 22px;margin-bottom:22px;border:0}
.menu nav a.pc-mcta::after{content:none}
@media (max-width:700px){.menu nav a.pc-mcta{border:0;padding:12px 22px;display:inline-flex}.menu nav .pc-mh+a{border-top:1px solid rgba(255,255,255,.18)}}
@media (max-width:1180px){.top #langSel{display:none}}

.head{--hb:#ffffff;--ht:#2b2b2d;background:var(--hb);color:#111;padding-bottom:40px}
.head .empty{background:var(--ht)}
.head .logo b,.head .hero2 h1,.head .top .menu-btn{color:#111}
.head .nav a,.head .logo small,.head .where,.head .hero2 p{color:#6b6b6b}
.head .nav a:first-child{color:#111;border-bottom-color:#111}
.head .nav a:hover{color:#111}
.head .card{background:#ecebe6;color:#111}
.head .card .live i{box-shadow:0 0 0 3px #bfe8cf}
.head .btn.w{background:#111;color:#fff}
.head .btn.o{border-color:#cfcfcf;color:#111}
:root{--grey:#7a7a7a;--line:#2a2a2a}
.top{display:flex;align-items:center;justify-content:space-between;padding:26px 3.4vw;gap:20px}
.logo{display:flex;flex-direction:column;align-items:flex-start;gap:3px;text-decoration:none;line-height:1}
.logo b{font-weight:600;font-size:24px;letter-spacing:-.04em;color:#fff}
.logo .lp{color:#111}.logo .lc{color:#ff5b1f}
.logo .bt{display:inline-block;vertical-align:middle;margin-left:7px;border:1.5px solid #111;border-radius:99px;padding:3px 7px;font-size:11px;font-style:normal;font-weight:600;letter-spacing:0;line-height:1;color:#111}
.logo small,.where{font-family:ui-monospace,"SF Mono",Menlo,monospace;font-size:12px;letter-spacing:.12em;color:#8a8a8a;text-transform:uppercase}
.nav{display:flex;gap:clamp(14px,1.9vw,34px)}
.nav a{text-decoration:none;color:#9a9a9a;font-size:clamp(15px,1.2vw,18px);padding-bottom:4px;white-space:nowrap}
.nav a:first-child{color:#fff;border-bottom:2px solid #fff}
.nav a:hover{color:#fff}
.top .menu-btn{position:static;display:none;color:#fff;mix-blend-mode:normal}
.grid{display:grid;grid-template-columns:repeat(10,1fr);gap:14px;padding:8px 3.4vw 3.4vw}
.tile{aspect-ratio:1;border-radius:10px;overflow:hidden;display:block;opacity:0;transform:scale(.96);animation:in .7s cubic-bezier(.2,.7,.2,1) forwards;animation-delay:var(--d)}
@keyframes in{to{opacity:1;transform:none}}
.empty{background:#1d1d1f}
.gap{animation:none}
.img img{width:100%;height:100%;object-fit:cover;transition:transform .5s}
.img:hover img{transform:scale(1.05)}
.card{background:#ecebe6;color:#111;text-decoration:none;padding:14px 16px;display:flex;flex-direction:column;justify-content:space-between}
.card .live,.card .until{font-family:ui-monospace,Menlo,monospace;font-size:12px;letter-spacing:.06em;text-transform:uppercase;display:flex;align-items:center;gap:7px}
.card .live i{width:10px;height:10px;border-radius:50%;background:#46c37b;box-shadow:0 0 0 3px #bfe8cf}
.card b{font-weight:500;font-size:clamp(13px,1.2vw,19px);line-height:1.2;letter-spacing:-.01em}
.hero2{display:flex;justify-content:space-between;align-items:flex-end;padding:30px 3.4vw 10px;gap:30px}
.hero2 h1{font-weight:600;font-size:clamp(34px,4.6vw,72px);line-height:1;letter-spacing:-.045em;max-width:16ch;color:#fff}
.hero2 p{max-width:36ch;color:#9a9a9a;font-size:17px;line-height:1.5}
.hero2 .acts{display:flex;gap:10px;margin-top:18px}
.btn{display:inline-block;border-radius:99px;padding:13px 22px;font-weight:600;font-size:15px;text-decoration:none}
.btn.w{background:#fff;color:#111}.btn.o{border:1px solid #444;color:#fff}
.statement span{color:#6a6a6a}
.statement .w{color:#3f3f3f;transition:color .25s}
.statement .w.on{color:#fff}
.lead,.step p,.faq p{color:#a5a5a5}
.fee.grey strong{color:#333}
.founders{background:#ecebe6;color:#111}
.founders .lead{color:#555}
.perks li{border-color:#cfcfc8;color:#333}.perks li b{color:#111}
.pill{background:#111;color:#fff}.pill:hover{background:#333}
.pill.ghost{background:transparent;color:#111}.pill.ghost:hover{background:#dcdad3}
.gallery img{border-radius:10px}
footer .big{color:#fff}
.foot{color:#888}
@media (max-width:1320px){.where{display:none}.nav{gap:24px}.card .until{display:none}}
@media (max-width:1180px){.nav{display:none}.top .menu-btn{display:block}}
@media (max-width:1000px){
 .grid{grid-template-columns:repeat(4,1fr);gap:10px}.grid .gap{display:none}.grid .empty:nth-of-type(3n){display:none}
 .hero2{flex-direction:column;align-items:flex-start}}
@media (max-width:560px){.logo small{font-size:10px;letter-spacing:.08em}.card{padding:9px 10px}.card .live{font-size:10px}.card .until{display:none}}
@media (prefers-reduced-motion:reduce){.tile{animation:none;opacity:1;transform:none}}
'''
extra_en='idx:"Home",cardTop:"Now open",cardT:"Founding sellers",cardB:"Join before launch",h1:"A marketplace where your shop belongs to you",h1p:"Sell jewellery, ceramics, art, templates, music and more straight to buyers. No company in the middle.",'
extra_tr='idx:"Ana sayfa",cardTop:"Şimdi açık",cardT:"Kurucu satıcılar",cardB:"Açılıştan önce katıl",h1:"Mağazanın gerçekten sana ait olduğu pazar yeri",h1p:"Takı, seramik, sanat, şablon, müzik ve daha fazlasını doğrudan alıcılara sat. Arada şirket yok.",sub:"El yapımı ve dijital pazar yeri",'
script=script.replace('en:{','en:{m7:"Install",ins:"How to install PeerCraft",'+extra_en,1).replace('tr:{','tr:{m7:"Kurulum",ins:"PeerCraft nasıl kurulur",'+extra_tr,1)
old_detect="let saved=null; try{saved=localStorage.getItem('pc-lang')}catch(e){}\nsetLang(saved||((navigator.language||'').startsWith('tr')?'tr':'en'));"
assert old_detect in script, 'detect'
new_detect=("Object.assign(T,"+json.dumps(L,ensure_ascii=False)+");\n"
 "const MT="+json.dumps(M.TXT,ensure_ascii=False)+";for(const k in MT)if(T[k])Object.assign(T[k],MT[k]);\n"
 "const NAMES="+json.dumps(NAMES,ensure_ascii=False)+";\n"
 "const CC={TR:'tr',CY:'tr',DE:'de',AT:'de',LI:'de',FR:'fr',BE:'fr',LU:'fr',MC:'fr',SN:'fr',CI:'fr',MA:'fr',TN:'fr',DZ:'fr',ES:'es',MX:'es',AR:'es',CO:'es',CL:'es',PE:'es',VE:'es',EC:'es',GT:'es',CU:'es',BO:'es',DO:'es',HN:'es',PY:'es',SV:'es',NI:'es',CR:'es',PA:'es',UY:'es',IT:'it',SM:'it',PT:'pt',BR:'pt',AO:'pt',MZ:'pt',NL:'nl',PL:'pl',JP:'ja'};\n"
 "document.querySelectorAll('.langsel').forEach(sel=>{Object.keys(NAMES).forEach(k=>sel.add(new Option(NAMES[k],k)));sel.onchange=()=>{setLang(sel.value);try{localStorage.setItem('pc-lang-manual','1')}catch(e){}}});\n"
 "let saved=null,manual=null; try{saved=localStorage.getItem('pc-lang');manual=localStorage.getItem('pc-lang-manual')}catch(e){}\n"
 "function fromBrowser(){for(const l of (navigator.languages||[navigator.language||''])){const k=(l||'').slice(0,2).toLowerCase();if(T[k])return k}return null}\n"
 "setLang(manual&&saved&&T[saved]?saved:(fromBrowser()||'en'));\n"
 "if(!manual){fetch('/cc',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(d=>{const k=d&&CC[d.c];if(k&&T[k])setLang(k)}).catch(()=>{})}")
script=script.replace(old_detect,new_detect)
script=script.replace("document.querySelectorAll('[data-lang]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.lang===l));","document.querySelectorAll('[data-lang]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.lang===l));document.querySelectorAll('.langsel').forEach(x=>x.value=l);")
# allow innerHTML for card title
script=script.replace("if(el.hasAttribute('data-html'))","if(el.hasAttribute('data-html')||el.dataset.t==='cardT')")
html=f'''<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>PeerCraft — the peer-to-peer marketplace for handmade and digital craft</title>
<meta name="description" content="Sell handmade goods, art, templates, music and more directly to buyers. Built on Holochain."><link rel="icon" href="/brand/peercraft-logo-black.svg" type="image/svg+xml"><link rel="canonical" href="https://peer-craft.com/"><meta property="og:type" content="website"><meta property="og:site_name" content="PeerCraft"><meta property="og:title" content="PeerCraft: the peer-to-peer marketplace for handmade and digital craft"><meta property="og:description" content="Sell handmade goods, art, templates, music and more directly to buyers. Your shop and your customers' data stay with you."><meta property="og:url" content="https://peer-craft.com/"><meta property="og:image" content="https://peer-craft.com/img/og.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@400;500;600;800&display=swap" rel="stylesheet">
<style>{css}</style></head><body>
{menu}
<main id="top">
<div class="head">
<header class="top">
  <a class="logo" href="#top"><b><img src="/brand/peercraft-logo.svg" alt="Peer Craft" width="108" height="34" style="display:inline-block;vertical-align:middle;width:108px;height:34px"> <i class="bt">Beta</i></b><small data-t="sub">Handmade &amp; digital marketplace</small></a>
  <nav class="nav" aria-label="Site">{M.desktop("data-t")}</nav>
  <select id="langSel" class="langsel" aria-label="Language"></select>
  {M.cta("data-t")}
  <button class="corner menu-btn" id="menuBtn" aria-expanded="false" aria-controls="menu" data-t="menu">Menu</button>
</header>
<div class="grid" aria-label="PeerCraft products">
{grid}
</div>
<div class="hero2">
  <h1 data-t="h1">A marketplace where your shop belongs to you</h1>
  <div><p data-t="h1p">Sell jewellery, ceramics, art, templates, music and more straight to buyers. No company in the middle.</p>
  <div class="acts"><a class="btn w" href="#sellers" data-t="open">Open your shop</a><a class="btn o" href="shop/" data-t="browse">Browse the shop</a></div></div>
</div>
</div>
{sections.replace('<footer>','</main><footer>',1) if False else sections}
<script>{script}
// scroll-lit statement
const st=document.querySelector('.statement');
function wrapSt(){{const cj=document.documentElement.lang==='ja';const tx=st.textContent.trim();const t=cj?[...tx]:tx.split(/\s+/);st.innerHTML=t.map(w=>'<span class="w">'+w.replace(/</g,'&lt;')+'</span>').join(cj?'':' ');litSt();}}
function litSt(){{const ws=st.querySelectorAll('.w');if(matchMedia('(prefers-reduced-motion: reduce)').matches){{ws.forEach(w=>w.classList.add('on'));return;}}
 const r=st.getBoundingClientRect(),vh=innerHeight;let p=(vh*.85-r.top)/(r.height+vh*.4);p=Math.max(0,Math.min(1,p));const n=Math.round(p*ws.length);
 ws.forEach((w,i)=>w.classList.toggle('on',i<n));}}
const _setLang=setLang; setLang=function(l){{_setLang(l);wrapSt();}};
wrapSt(); addEventListener('scroll',litSt,{{passive:true}}); addEventListener('resize',litSt);
</script>
<script>{M.DD_JS}</script>
<script src="/founders.js" defer></script>
<script src="/social.js" defer></script>
<script src="/visit.js" defer></script>
</body></html>'''
html=html.replace('</footer>\n<script>','</footer>\n<script>')
open(__import__('sys').argv[1] if len(__import__('sys').argv)>1 else __import__('os').path.join(__import__('os').path.dirname(__file__), '..', 'public', 'index.html'),'w').write(html)
