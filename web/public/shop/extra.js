// Small additions of the browser shop: how an item was made, favourite lists and price drops,
// estimated arrival, a receipt to print, sellers' countries. Uses helpers of index.html when called.
const PCX = (() => {
  const W = {
    en: { hand: 'Handmade by {n}', design: 'Designed by {n}', pick: 'Handpicked by {n}', supply: 'Supplies from {n}', ai: 'Made with the help of AI', handH: 'The seller makes this item.', designH: "The seller's own design, produced with help.", pickH: 'Vintage, natural or chosen by the seller.', supplyH: 'Materials and tools for making things.',
      all: 'All', newL: '+ New list', name: 'Name of the list', save: 'Save', to: 'Add to a list', no: 'No list', del: 'Delete this list', drop: 'Price dropped', was: 'was {p}', eta: 'Estimated arrival: {d}', ready: 'Ready to send in {n} work days', rec: 'Print receipt', recT: 'Receipt', seller: 'Seller', from: 'Country of the seller' },
    tr: { hand: '{n} tarafından el yapımı', design: '{n} tasarımı', pick: '{n} tarafından seçildi', supply: '{n} malzemeleri', ai: 'Yapay zekâ yardımıyla yapıldı', handH: 'Bu ürünü satıcı kendisi yapıyor.', designH: 'Satıcının kendi tasarımı, yardım alarak üretildi.', pickH: 'Vintage, doğal ya da satıcının seçtiği ürün.', supplyH: 'Bir şey yapmak için malzeme ve alet.',
      all: 'Hepsi', newL: '+ Yeni liste', name: 'Listenin adı', save: 'Kaydet', to: 'Listeye ekle', no: 'Liste yok', del: 'Bu listeyi sil', drop: 'Fiyatı düştü', was: 'önce {p}', eta: 'Tahmini varış: {d}', ready: '{n} iş gününde gönderime hazır', rec: 'Fişi yazdır', recT: 'Fiş', seller: 'Satıcı', from: 'Satıcının ülkesi' },
    fr: { hand: 'Fait main par {n}', design: 'Conçu par {n}', pick: 'Choisi par {n}', supply: 'Fournitures de {n}', ai: "Réalisé avec l'aide de l'IA", handH: 'Le vendeur fabrique cet article.', designH: 'Création du vendeur, produite avec de l’aide.', pickH: 'Vintage, naturel ou choisi par le vendeur.', supplyH: 'Matériel et outils pour créer.',
      all: 'Tout', newL: '+ Nouvelle liste', name: 'Nom de la liste', save: 'Enregistrer', to: 'Ajouter à une liste', no: 'Aucune liste', del: 'Supprimer cette liste', drop: 'Prix en baisse', was: 'avant {p}', eta: 'Arrivée estimée : {d}', ready: 'Prêt à expédier en {n} jours ouvrés', rec: 'Imprimer le reçu', recT: 'Reçu', seller: 'Vendeur', from: 'Pays du vendeur' },
    de: { hand: 'Handgemacht von {n}', design: 'Entworfen von {n}', pick: 'Ausgewählt von {n}', supply: 'Material von {n}', ai: 'Mit Hilfe von KI erstellt', handH: 'Der Verkäufer stellt diesen Artikel her.', designH: 'Eigener Entwurf, mit Unterstützung produziert.', pickH: 'Vintage, natürlich oder vom Verkäufer ausgewählt.', supplyH: 'Material und Werkzeug zum Selbermachen.',
      all: 'Alle', newL: '+ Neue Liste', name: 'Name der Liste', save: 'Speichern', to: 'Zu einer Liste', no: 'Keine Liste', del: 'Diese Liste löschen', drop: 'Preis gesunken', was: 'vorher {p}', eta: 'Voraussichtliche Ankunft: {d}', ready: 'Versandfertig in {n} Werktagen', rec: 'Beleg drucken', recT: 'Beleg', seller: 'Verkäufer', from: 'Land des Verkäufers' },
    es: { hand: 'Hecho a mano por {n}', design: 'Diseñado por {n}', pick: 'Seleccionado por {n}', supply: 'Materiales de {n}', ai: 'Hecho con ayuda de IA', handH: 'El vendedor fabrica este artículo.', designH: 'Diseño propio del vendedor, producido con ayuda.', pickH: 'Vintage, natural o elegido por el vendedor.', supplyH: 'Materiales y herramientas para crear.',
      all: 'Todo', newL: '+ Nueva lista', name: 'Nombre de la lista', save: 'Guardar', to: 'Añadir a una lista', no: 'Sin lista', del: 'Eliminar esta lista', drop: 'Ha bajado de precio', was: 'antes {p}', eta: 'Llegada estimada: {d}', ready: 'Listo para enviar en {n} días laborables', rec: 'Imprimir recibo', recT: 'Recibo', seller: 'Vendedor', from: 'País del vendedor' },
    it: { hand: 'Fatto a mano da {n}', design: 'Progettato da {n}', pick: 'Scelto da {n}', supply: 'Materiali di {n}', ai: "Realizzato con l'aiuto dell'IA", handH: 'Il venditore realizza questo articolo.', designH: 'Design del venditore, prodotto con un aiuto.', pickH: 'Vintage, naturale o scelto dal venditore.', supplyH: 'Materiali e strumenti per creare.',
      all: 'Tutti', newL: '+ Nuova lista', name: 'Nome della lista', save: 'Salva', to: 'Aggiungi a una lista', no: 'Nessuna lista', del: 'Elimina questa lista', drop: 'Prezzo ridotto', was: 'prima {p}', eta: 'Arrivo stimato: {d}', ready: 'Pronto da spedire in {n} giorni lavorativi', rec: 'Stampa ricevuta', recT: 'Ricevuta', seller: 'Venditore', from: 'Paese del venditore' },
    pt: { hand: 'Feito à mão por {n}', design: 'Desenhado por {n}', pick: 'Escolhido por {n}', supply: 'Materiais de {n}', ai: 'Feito com a ajuda de IA', handH: 'O vendedor faz este artigo.', designH: 'Design do vendedor, produzido com ajuda.', pickH: 'Vintage, natural ou escolhido pelo vendedor.', supplyH: 'Materiais e ferramentas para criar.',
      all: 'Todos', newL: '+ Nova lista', name: 'Nome da lista', save: 'Guardar', to: 'Adicionar a uma lista', no: 'Sem lista', del: 'Eliminar esta lista', drop: 'Preço mais baixo', was: 'antes {p}', eta: 'Chegada prevista: {d}', ready: 'Pronto a enviar em {n} dias úteis', rec: 'Imprimir recibo', recT: 'Recibo', seller: 'Vendedor', from: 'País do vendedor' },
    nl: { hand: 'Handgemaakt door {n}', design: 'Ontworpen door {n}', pick: 'Uitgekozen door {n}', supply: 'Materialen van {n}', ai: 'Gemaakt met hulp van AI', handH: 'De verkoper maakt dit artikel.', designH: 'Eigen ontwerp, met hulp geproduceerd.', pickH: 'Vintage, natuurlijk of gekozen door de verkoper.', supplyH: 'Materialen en gereedschap om zelf te maken.',
      all: 'Alles', newL: '+ Nieuwe lijst', name: 'Naam van de lijst', save: 'Opslaan', to: 'Aan een lijst toevoegen', no: 'Geen lijst', del: 'Deze lijst verwijderen', drop: 'Prijs verlaagd', was: 'was {p}', eta: 'Verwachte aankomst: {d}', ready: 'Klaar voor verzending in {n} werkdagen', rec: 'Bon afdrukken', recT: 'Bon', seller: 'Verkoper', from: 'Land van de verkoper' },
    pl: { hand: 'Ręcznie wykonane przez {n}', design: 'Zaprojektowane przez {n}', pick: 'Wybrane przez {n}', supply: 'Materiały od {n}', ai: 'Wykonane z pomocą AI', handH: 'Sprzedawca sam wykonuje ten przedmiot.', designH: 'Własny projekt sprzedawcy, wykonany z pomocą.', pickH: 'Vintage, naturalne lub wybrane przez sprzedawcę.', supplyH: 'Materiały i narzędzia do tworzenia.',
      all: 'Wszystkie', newL: '+ Nowa lista', name: 'Nazwa listy', save: 'Zapisz', to: 'Dodaj do listy', no: 'Bez listy', del: 'Usuń tę listę', drop: 'Niższa cena', was: 'było {p}', eta: 'Przewidywana dostawa: {d}', ready: 'Gotowe do wysyłki w {n} dni roboczych', rec: 'Drukuj potwierdzenie', recT: 'Potwierdzenie', seller: 'Sprzedawca', from: 'Kraj sprzedawcy' },
    ja: { hand: '{n}のハンドメイド', design: '{n}のデザイン', pick: '{n}のセレクト', supply: '{n}の材料', ai: 'AIの助けを借りて制作', handH: '出品者が自分で作っています。', designH: '出品者のデザインで、協力を得て製作しています。', pickH: 'ヴィンテージ、天然素材、または出品者が選んだ品です。', supplyH: 'ものづくりの材料と道具です。',
      all: 'すべて', newL: '+ 新しいリスト', name: 'リストの名前', save: '保存', to: 'リストに追加', no: 'リストなし', del: 'このリストを削除', drop: '値下げ', was: '以前は {p}', eta: 'お届け予定：{d}', ready: '{n}営業日で発送準備完了', rec: '領収書を印刷', recT: '領収書', seller: '出品者', from: '出品者の国' },
  };
  const w = () => W[lang] || W.en;
  const read = k => { try { const o = JSON.parse(localStorage.getItem(k) || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch { return {}; } };
  const keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const KINDS = ['hand', 'design', 'pick', 'supply'];

  // How it was made: `more.made` and `more.ai`, chosen by the seller (ui/src/views/MadeHow.svelte).
  function madeRows(p, name, old) {
    const m = moreOf(p), k = KINDS.includes(m.made) ? m.made : '';
    return `<li><span class="ic">✋</span>${k ? `${esc(w()[k].replace('{n}', name))}<small class="madeh">${esc(w()[k + 'H'])}</small>` : esc(old)}</li>${m.ai === 1 ? `<li><span class="ic">✦</span>${esc(w().ai)}</li>` : ''}`;
  }

  // Favourites: one list per item and the price when the heart was pressed, in this browser only.
  const LIST = 'pc-favlist', NAMES = 'pc-favnames', PRICE = 'pc-favprice';
  const now = p => { const v = Number(lowPrice(p)); return v > 0 ? Math.round(v * (100 - (saleFor(p) || 0))) / 100 : 0; };
  function noteFav(p, on) {
    const pr = read(PRICE), li = read(LIST);
    if (on && p && p.price_fiat) pr[p.id] = [now(p), p.store.currency]; else if (!on && p) { delete pr[p.id]; delete li[p.id]; }
    keep(PRICE, pr); keep(LIST, li);
  }
  /** The price it had, when it is lower now. */
  function dropOf(p) {
    const x = read(PRICE)[p.id], v = now(p);
    return Array.isArray(x) && x[1] === p.store.currency && v > 0 && v < x[0] - 0.004 ? x[0] : 0;
  }
  // Hearts from before this was kept: today's price is the one to compare with.
  function catchUp(all) { const pr = read(PRICE); let n = 0; for (const p of all) if (p.price_fiat && !pr[p.id]) { pr[p.id] = [now(p), p.store.currency]; n++; } if (n) keep(PRICE, pr); }
  const names = () => { const n = read(NAMES); return Array.isArray(n.l) ? n.l : []; };
  const inList = p => { const l = state.favList || ''; return !l || (l === '\u0000drop' ? dropOf(p) > 0 : read(LIST)[p.id] === l); };
  function favBar(all) {
    const l = state.favList || '', li = read(LIST), drops = all.filter(dropOf).length;
    const chip = (v, t, n) => `<button type="button" class="favl" aria-pressed="${l === v}" data-favl="${esc(v)}">${esc(t)}${n == null ? '' : ` (${n})`}</button>`;
    return `<div class="favls">${chip('', w().all, all.length)}${drops ? chip('\u0000drop', '↓ ' + w().drop, drops) : ''}${names().map(x => chip(x, x, all.filter(p => li[p.id] === x).length)).join('')}
      <button type="button" class="favl new" data-favnew>${esc(w().newL)}</button>${l && l !== '\u0000drop' ? `<button type="button" class="link" data-favdel="${esc(l)}">${esc(w().del)}</button>` : ''}
      <form class="favnew" hidden><input maxlength="40" required aria-label="${esc(w().name)}" placeholder="${esc(w().name)}"><button class="ghostbtn">${esc(w().save)}</button></form></div>`;
  }
  function favExtra(p) {
    const d = dropOf(p), all = names(), at = read(LIST)[p.id] || '';
    return `<div class="favx">${d ? `<span class="favdrop">↓ ${esc(w().drop)} · ${esc(w().was.replace('{p}', show(String(d), p.store.currency)))}</span>` : ''}${all.length ? `<select data-favto="${esc(p.id)}" aria-label="${esc(w().to)}"><option value="">${esc(at ? w().no : w().to)}</option>${all.map(x => `<option ${x === at ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>` : ''}</div>`;
  }
  document.addEventListener('click', e => {
    const c = e.target.closest('[data-favl]'); if (c) { state.favList = c.dataset.favl; return renderList(); }
    if (e.target.closest('[data-favnew]')) { const f = document.querySelector('.favnew'); f.hidden = !f.hidden; if (!f.hidden) f.querySelector('input').focus(); return; }
    const d = e.target.closest('[data-favdel]'); if (!d) return;
    const li = read(LIST); for (const k in li) if (li[k] === d.dataset.favdel) delete li[k];
    keep(LIST, li); keep(NAMES, { l: names().filter(x => x !== d.dataset.favdel) }); state.favList = ''; renderList();
  });
  document.addEventListener('submit', e => {
    if (!e.target.matches('.favnew')) return; e.preventDefault();
    const n = e.target.querySelector('input').value.trim().slice(0, 40); if (!n) return;
    if (!names().includes(n)) keep(NAMES, { l: [...names(), n].slice(0, 30) }); renderList();
  });
  document.addEventListener('change', e => {
    const s = e.target.closest && e.target.closest('[data-favto]'); if (!s) return;
    const li = read(LIST); if (s.value) li[s.dataset.favto] = s.value; else delete li[s.dataset.favto];
    keep(LIST, li); renderList();
  });

  // Estimated arrival, as in the app (ProductPage.svelte): work days to make it, then 3 to 10 days in the post.
  function eta(p) {
    if (p.kind !== 'physical' || p.processing_days == null || p.in_stock === false) return '';
    const day = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
    let r = new Date(); for (let n = p.processing_days; n > 0;) { r = day(r, 1); if (r.getDay() % 6) n--; }
    const f = d => d.toLocaleDateString(lang, { day: 'numeric', month: 'short' });
    return `<li><span class="ic">◷</span>${esc(w().eta.replace('{d}', `${f(day(r, 3))} – ${f(day(r, 10))}`))}</li>${p.processing_days ? `<li><span class="ic">◷</span>${esc(w().ready.replace('{n}', p.processing_days))}</li>` : ''}`;
  }

  // A receipt for one order, in its own hidden page; only plain text goes in.
  function receipt(o, shop, rows) {
    const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'; f.setAttribute('aria-hidden', 'true'); document.body.append(f);
    const d = f.contentDocument, el = (n, t) => { const x = d.createElement(n); x.textContent = t; return x; };
    d.title = `PeerCraft ${w().recT}`;
    d.head.append(el('style', 'body{font:14px/1.6 system-ui,sans-serif;color:#111;margin:32px}h1{font-size:22px;border-bottom:2px solid #111;padding-bottom:12px}dl{display:grid;grid-template-columns:max-content 1fr;gap:6px 24px}dt{color:#555}dd{margin:0}footer{margin-top:28px;color:#555;font-size:12px}'));
    const dl = d.createElement('dl');
    for (const [k, v] of [[w().seller, shop], ...rows]) if (v) dl.append(el('dt', k), el('dd', v));
    d.body.append(el('h1', w().recT), el('h2', o.title), dl, el('footer', 'peer-craft.com'));
    f.contentWindow.addEventListener('afterprint', () => setTimeout(() => f.remove(), 500));
    setTimeout(() => { f.contentWindow.focus(); f.contentWindow.print(); }, 100);
  }

  // The countries sellers wrote in their shop's location.
  const CC = 'AT AU BE BG BR CA CH CL CN CO CZ DE DK EE EG ES FI FR GB GR HR HU ID IE IL IN IS IT JP KR LT LU LV MA MX MY NL NO NZ PE PH PL PT RO RS SE SG SI SK TH TN TR TW UA US VN ZA'.split(' ');
  const countries = list => { const shops = new Map(list.map(p => [p.store.id, p])); return CC.filter(c => [...shops.values()].some(p => inCountry(p, c))).sort((a, b) => countryName(a, lang).localeCompare(countryName(b, lang))); };
  return { w, madeRows, noteFav, catchUp, inList, favBar, favExtra, eta, receipt, countries };
})();
