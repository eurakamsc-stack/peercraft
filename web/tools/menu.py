"""The site menu, shared by the home page (build.py) and the other pages (build_nav.py).

Only links to other pages: no links that jump inside one page. Pages are grouped under
"Sell" and "Help" (drop-down on wide screens, headed groups in the phone menu), and
"Open your shop" is a button on the right. To add a page, add it to a group here (and its
words to TXT), then run build.py and build_nav.py.
Each item is (id, text key, address). The id marks the page you are on (pcHeader's 2nd
argument): m3 shop, m7 open a shop, m6 pricing, m5 questions."""
import html

SHOP = ('m3', 'shop', '/shop/')
GROUPS = [
  ('g_sell', [('pay', 's_pay', '/help/#get-paid'), ('m7', 's_start', '/start/'), ('m6', 'm6', '/pricing/'), ('ideas', 's_ideas', '/ideas/')]),
  ('g_help', [('help', 's_help', '/help/'), ('m5', 'm5', '/faq/'), ('contact', 's_contact', '/contact/')]),
]
CTA = ('cta', 'open', '/start/')

# Words of the new menu items (the others, m5 m6 open, are already in langs.py / the home page).
TXT = {
  'en': dict(s_pay='Get paid in your country', shop='Shop', g_sell='Sell', g_help='Help', s_start='How to open a shop', s_ideas="What's missing?", s_help='Help center', s_contact='Contact us'),
  'tr': dict(s_pay='Ülkende nasıl ödeme alırsın', shop='Mağaza', g_sell='Satış yap', g_help='Yardım', s_start='Mağaza nasıl açılır', s_ideas='Ne eksik?', s_help='Yardım merkezi', s_contact='Bize yazın'),
  'de': dict(s_pay='So wirst du in deinem Land bezahlt', shop='Shop', g_sell='Verkaufen', g_help='Hilfe', s_start='So eröffnest du einen Shop', s_ideas='Was fehlt?', s_help='Hilfe-Center', s_contact='Kontakt'),
  'fr': dict(s_pay='Être payé dans votre pays', shop='Boutique', g_sell='Vendre', g_help='Aide', s_start='Ouvrir une boutique', s_ideas='Que manque-t-il ?', s_help="Centre d'aide", s_contact='Nous contacter'),
  'es': dict(s_pay='Cobrar en tu país', shop='Tienda', g_sell='Vender', g_help='Ayuda', s_start='Cómo abrir una tienda', s_ideas='¿Qué falta?', s_help='Centro de ayuda', s_contact='Contacto'),
  'it': dict(s_pay='Farti pagare nel tuo paese', shop='Negozio', g_sell='Vendere', g_help='Aiuto', s_start='Come aprire un negozio', s_ideas='Cosa manca?', s_help='Centro assistenza', s_contact='Contattaci'),
  'pt': dict(s_pay='Receber no seu país', shop='Loja', g_sell='Vender', g_help='Ajuda', s_start='Como abrir uma loja', s_ideas='O que está faltando?', s_help='Central de ajuda', s_contact='Fale conosco'),
  'nl': dict(s_pay='Betaald worden in jouw land', shop='Winkel', g_sell='Verkopen', g_help='Hulp', s_start='Zo open je een winkel', s_ideas='Wat mist er?', s_help='Helpcentrum', s_contact='Contact'),
  'pl': dict(s_pay='Płatności w twoim kraju', shop='Sklep', g_sell='Sprzedawaj', g_help='Pomoc', s_start='Jak otworzyć sklep', s_ideas='Czego brakuje?', s_help='Centrum pomocy', s_contact='Kontakt'),
  'ja': dict(s_pay='あなたの国での受け取り方', shop='ショップ', g_sell='出品する', g_help='ヘルプ', s_start='ショップの開き方', s_ideas='足りないもの', s_help='ヘルプセンター', s_contact='お問い合わせ'),
}
OPEN = {'en': 'Open your shop', 'tr': 'Mağazanı aç'}  # the others are langs.L[..]['open']
EN = dict(TXT['en'], m5='Questions', m6='Pricing')


def links():
  """Every page in the menu as (text key, address), the shop first (for the shop page's own list)."""
  out = [SHOP[1:]]
  for _, items in GROUPS:
    out += [i[1:] for i in items]
  return out


def desktop(attr):
  """Wide-screen menu: Shop, Sell v, Help v. attr is the text attribute: data-t (home) or data-k."""
  e = html.escape
  def a(i, cls=''):
    return f'<a href="{e(i[2])}" data-id="{i[0]}" {attr}="{i[1]}"{cls}>{e(EN[i[1]])}</a>'
  out = [a(SHOP, ' class="pc-l"')]
  for n, (g, items) in enumerate(GROUPS):
    out.append(f'<div class="pc-dd"><button type="button" class="pc-l" aria-expanded="false" aria-controls="pc-dd{n}" {attr}="{g}">{TXT["en"][g]}</button>'
               f'<div class="pc-ddm" id="pc-dd{n}">' + ''.join(a(i) for i in items) + '</div></div>')
  return ''.join(out)


def phone(attr):
  """Phone menu: the button first, the shop, then each group under a small heading."""
  e = html.escape
  def a(i):
    return f'<a href="{e(i[2])}" data-id="{i[0]}" {attr}="{i[1]}">{e(EN[i[1]])}</a>'
  out = [f'<a class="pc-mcta" href="{CTA[2]}" {attr}="{CTA[1]}">{OPEN["en"]}</a>', a(SHOP)]
  for g, items in GROUPS:
    out.append(f'<p class="pc-mh" {attr}="{g}">{TXT["en"][g]}</p>' + ''.join(a(i) for i in items))
  return ''.join(out)


def cta(attr):
  return f'<a class="pc-cta" href="{CTA[2]}" {attr}="{CTA[1]}">{OPEN["en"]}</a>'


# Opens and closes the drop-downs: hover with a mouse (a click right after the hover keeps it open), click or Enter/Space, Esc closes,
# leaving with Tab or clicking elsewhere closes. Same code on every page.
DD_JS = r'''(function(){function sh(d,o){d.classList.toggle("open",o);d.querySelector("button").setAttribute("aria-expanded",String(o))}
document.querySelectorAll(".pc-dd").forEach(function(d){var b=d.querySelector("button"),t,h=false;
 b.addEventListener("click",function(){var o=h||!d.classList.contains("open");h=false;document.querySelectorAll(".pc-dd.open").forEach(function(x){sh(x,false)});sh(d,o)});
 d.addEventListener("mouseenter",function(e){if(matchMedia("(hover:hover)").matches){clearTimeout(t);if(!d.classList.contains("open"))h=true;sh(d,true)}});
 d.addEventListener("mouseleave",function(){if(matchMedia("(hover:hover)").matches)t=setTimeout(function(){h=false;sh(d,false)},180)});
 d.addEventListener("focusout",function(e){if(!d.contains(e.relatedTarget))sh(d,false)});
 d.addEventListener("keydown",function(e){if(e.key==="Escape"&&d.classList.contains("open")){e.stopPropagation();sh(d,false);b.focus()}})});
document.addEventListener("click",function(e){document.querySelectorAll(".pc-dd.open").forEach(function(d){if(!d.contains(e.target))sh(d,false)})})})();'''

# Drop-down and button look (light header). Phone menu look is added by each page.
CSS = (
  ".pc-dd{position:relative}"
  ".pc-dd>button{font:inherit;background:none;border:0;cursor:pointer;display:inline-flex;align-items:center;gap:6px;padding:0 0 4px}"
  ".pc-dd>button::after{content:'';width:7px;height:7px;border-right:1.6px solid currentColor;border-bottom:1.6px solid currentColor;transform:translateY(-3px) rotate(45deg);transition:transform .15s}"
  ".pc-dd.open>button::after{transform:translateY(1px) rotate(225deg)}"
  ".pc-ddm{display:none;position:absolute;left:-14px;top:calc(100% + 10px);z-index:50;min-width:230px;background:#fff;border:1px solid #e6e6e6;border-radius:14px;box-shadow:0 14px 34px rgba(0,0,0,.12);padding:8px}"
  ".pc-ddm::before{content:'';position:absolute;left:0;right:0;top:-12px;height:12px}"
  ".pc-dd.open .pc-ddm{display:block}"
  ".pc-ddm a{display:block;padding:10px 12px;border-radius:9px;color:#111!important;text-decoration:none;white-space:nowrap;font-size:16px;border:0!important}"
  ".pc-ddm a:hover,.pc-ddm a:focus-visible{background:#f3f2ef}.pc-ddm a.on{font-weight:600}"
  ".pc-cta{flex:none;display:inline-flex;align-items:center;background:#ff5b1f;color:#fff!important;text-decoration:none;font-weight:600;font-size:15px;border-radius:99px;padding:10px 18px;white-space:nowrap;border:0!important}"
  ".pc-cta:hover{background:#e84a10}"
)
