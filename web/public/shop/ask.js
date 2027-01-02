// "Ask the seller" for website buyers, without an account or the app.
//
// The shop's app puts a mailbox key on the shop (`inbox` in the shop's `more` text). The message
// is locked here, in the buyer's browser, for that key (nacl box, with a key pair made for this
// conversation). peer-craft.com/api/ask hands the locked envelope to the node, which leaves it on
// the network as a note about the shop; neither can open it. The shop answers with notes that hang
// under the conversation's "thread" id, locked for the buyer's key. The buyer's secret key stays in
// this browser (localStorage pc-asks) and in the private link /shop/#/m/<shop>/<thread>/<key>:
// the part after # never leaves the browser.
//
// Needs nacl.min.js and window.PCShop = {call, lang, esc, main} from index.html.
(function () {
  const KEY = 'pc-asks', WANTS = 'pc-wants', MAX = 2000;
  const W = {
    en: { ask: 'Ask the seller', askOrder: 'Message the seller', title: 'Message {s}', about: 'About: {t}', name: 'Your name', msg: 'Your message', email: 'Your e-mail (optional)',
      emailWhy: 'The seller can answer you there too.', tell: 'E-mail me when the shop answers (the e-mail never contains the message)', send: 'Send', sending: 'Sending…', cancel: 'Close',
      locked: 'Locked in your browser: only the seller can read it.', sent: 'Message sent', sentP: 'The answer will appear in My messages, on this device. To read it on another device, save this private link:',
      copy: 'Copy link', copied: 'Copied', keep: 'Anyone with this link can read the conversation. Keep it to yourself.', mine: 'My messages', none: 'Messages you send to shops from this browser appear here.',
      you: 'You', shop: 'Shop', wait: 'Waiting for the answer…', reply: 'Write again', err: 'The message could not be sent. Try again later.', slow: 'Too many messages for now. Try again in a while.',
      noKey: "This conversation's key is not in this browser. Open the private link you saved when you wrote.", short: 'Write a message.', long: 'At most 2000 characters.', badMail: 'Check the e-mail address.', open: 'Open', order: 'About my order', notReady: 'This shop does not take website messages yet.',
      wCancel: "Ask to cancel", wReturn: "Ask to return it", wCancelP: "The shop has not sent it yet. It sees your request on the order and decides.", wReturnP: "The shop sees your request on the order and answers you. Its own return rules are on its shop page.", wWhy: "Why? (optional)", wMail: "The e-mail you ordered with", wMailP: "The shop checks it, so that nobody else can ask in your name.", wSend: "Send request", wNeedMail: "Write the e-mail you ordered with.", wHeadCancel: "Request to cancel: {t}", wHeadReturn: "Request to return: {t}", wAskedCancel: "You asked the shop to cancel this order on {d}.", wAskedReturn: "You asked the shop to take this order back on {d}." },
    tr: { ask: 'Satıcıya soru sor', askOrder: 'Satıcıya yaz', title: '{s} dükkânına yaz', about: 'Konu: {t}', name: 'Adın', msg: 'Mesajın', email: 'E-postan (isteğe bağlı)',
      emailWhy: 'Satıcı sana oradan da cevap verebilir.', tell: 'Dükkân cevap verince bana e-posta at (e-posta mesajın içini asla yazmaz)', send: 'Gönder', sending: 'Gönderiliyor…', cancel: 'Kapat',
      locked: 'Tarayıcında kilitlenir: sadece satıcı okuyabilir.', sent: 'Mesajın gönderildi', sentP: 'Cevap bu cihazda, Mesajlarım bölümünde görünecek. Başka bir cihazdan okumak için bu gizli linki sakla:',
      copy: 'Linki kopyala', copied: 'Kopyalandı', keep: 'Bu linke sahip olan herkes yazışmayı okuyabilir. Kimseyle paylaşma.', mine: 'Mesajlarım', none: 'Bu tarayıcıdan dükkânlara gönderdiğin mesajlar burada görünür.',
      you: 'Sen', shop: 'Dükkân', wait: 'Cevap bekleniyor…', reply: 'Tekrar yaz', err: 'Mesaj gönderilemedi. Biraz sonra tekrar dene.', slow: 'Şimdilik çok fazla mesaj gönderildi. Biraz sonra tekrar dene.',
      noKey: 'Bu yazışmanın anahtarı bu tarayıcıda yok. Yazarken sakladığın gizli linki aç.', short: 'Bir mesaj yaz.', long: 'En fazla 2000 harf.', badMail: 'E-posta adresini kontrol et.', open: 'Aç', order: 'Siparişim hakkında', notReady: 'Bu dükkân henüz siteden mesaj almıyor.',
      wCancel: "İptal iste", wReturn: "İade iste", wCancelP: "Dükkân bunu henüz göndermedi. İsteğini siparişin üstünde görür ve kararı o verir.", wReturnP: "Dükkân isteğini siparişin üstünde görür ve sana cevap verir. Kendi iade koşulları dükkân sayfasında yazar.", wWhy: "Neden? (isteğe bağlı)", wMail: "Sipariş verirken yazdığın e-posta", wMailP: "Senin adına başkası istekte bulunamasın diye dükkân bunu kontrol eder.", wSend: "İsteği gönder", wNeedMail: "Sipariş verirken yazdığın e-postayı yaz.", wHeadCancel: "İptal isteği: {t}", wHeadReturn: "İade isteği: {t}", wAskedCancel: "{d} tarihinde dükkândan bu siparişi iptal etmesini istedin.", wAskedReturn: "{d} tarihinde dükkândan iade istedin." },
    fr: { ask: 'Poser une question', askOrder: 'Écrire au vendeur', title: 'Écrire à {s}', about: 'Sujet : {t}', name: 'Votre nom', msg: 'Votre message', email: 'Votre e-mail (facultatif)',
      emailWhy: 'Le vendeur pourra aussi vous répondre par e-mail.', tell: "M'écrire quand la boutique répond (l'e-mail ne contient jamais le message)", send: 'Envoyer', sending: 'Envoi…', cancel: 'Fermer',
      locked: 'Verrouillé dans votre navigateur : seul le vendeur peut le lire.', sent: 'Message envoyé', sentP: 'La réponse apparaîtra dans Mes messages, sur cet appareil. Pour la lire ailleurs, gardez ce lien privé :',
      copy: 'Copier le lien', copied: 'Copié', keep: 'Toute personne qui a ce lien peut lire la conversation. Gardez-le pour vous.', mine: 'Mes messages', none: 'Les messages envoyés aux boutiques depuis ce navigateur apparaissent ici.',
      you: 'Vous', shop: 'Boutique', wait: 'En attente de la réponse…', reply: 'Écrire encore', err: "Le message n'a pas pu être envoyé. Réessayez plus tard.", slow: 'Trop de messages pour le moment. Réessayez plus tard.',
      noKey: "La clé de cette conversation n'est pas dans ce navigateur. Ouvrez le lien privé gardé lors de l'envoi.", short: 'Écrivez un message.', long: '2000 caractères au maximum.', badMail: "Vérifiez l'adresse e-mail.", open: 'Ouvrir', order: 'À propos de ma commande', notReady: "Cette boutique ne reçoit pas encore de messages du site.",
      wCancel: "Demander l'annulation", wReturn: "Demander un retour", wCancelP: "La boutique ne l'a pas encore envoyée. Elle voit votre demande sur la commande et décide.", wReturnP: "La boutique voit votre demande sur la commande et vous répond. Ses conditions de retour sont sur sa page.", wWhy: "Pourquoi ? (facultatif)", wMail: "L'e-mail utilisé pour la commande", wMailP: "La boutique le vérifie, pour que personne d'autre ne demande à votre place.", wSend: "Envoyer la demande", wNeedMail: "Écrivez l'e-mail utilisé pour la commande.", wHeadCancel: "Demande d'annulation : {t}", wHeadReturn: "Demande de retour : {t}", wAskedCancel: "Vous avez demandé l'annulation de cette commande le {d}.", wAskedReturn: "Vous avez demandé le retour de cette commande le {d}." },
  };
  const S = () => Object.assign({}, W.en, W[window.PCShop.lang()] || {});
  const esc = s => window.PCShop.esc(s);
  const nacl = window.nacl;
  const enc = new TextEncoder(), dec = new TextDecoder();
  const b64 = u => btoa(String.fromCharCode(...u));
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const url64 = u => b64(u).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unurl64 = s => unb64(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  const HASH = /^uhCkk[A-Za-z0-9_-]{48}$/;
  const EMAIL = /^[^\s@<>"]{1,64}@[^\s@<>"]{1,190}\.[A-Za-z]{2,24}$/;

  /** The shop's mailbox key (base64), or "" when its app does not take website messages yet. */
  function inboxOf(st) {
    try { const m = JSON.parse((st && st.more) || '{}'); return typeof m.inbox === 'string' && unb64(m.inbox).length === 32 ? m.inbox : ''; } catch { return ''; }
  }
  const load = () => { try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a : []; } catch { return []; } };
  const save = a => { try { localStorage.setItem(KEY, JSON.stringify(a.slice(0, 200))); } catch {} };
  const remember = c => { const a = load().filter(x => x.thread !== c.thread); a.unshift(c); save(a); };
  const linkOf = c => `${location.origin}/shop/#/m/${c.store}/${c.thread}/${url64(unb64(c.sec))}`;

  function seal(text, to, keys) {
    const n = nacl.randomBytes(24);
    return { n: b64(n), c: b64(nacl.box(enc.encode(text), n, unb64(to), keys.secretKey)) };
  }
  function open(n, c, other, sec) {
    try { const m = nacl.box.open(unb64(c), unb64(n), unb64(other), unb64(sec)); return m ? JSON.parse(dec.decode(m)) : null; } catch { return null; }
  }

  async function send(c, plain, notifyEmail) {
    const keys = nacl.box.keyPair.fromSecretKey(unb64(c.sec));
    const body = { store: c.store, to: c.to, from: b64(keys.publicKey), ...seal(JSON.stringify(plain), c.to, keys) };
    if (notifyEmail) body.notify = { email: notifyEmail, lang: window.PCShop.lang() };
    const r = await fetch('/api/ask', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    if (r.status === 429) throw new Error('slow');
    if (!r.ok) throw new Error('send');
    const j = await r.json();
    if (!HASH.test(j.thread || '')) throw new Error('send');
    return j.thread;
  }

  // ---- the "ask" window ------------------------------------------------------------------
  function button(st, item, order) {
    if (!inboxOf(st)) return '';
    const T = S();
    return `<button type="button" class="ghostbtn askbtn" data-ask="${esc(st.id)}" data-shop="${esc(st.name)}" data-inbox="${esc(inboxOf(st))}"${item ? ` data-item="${esc(item.id)}" data-title="${esc(item.title)}"` : ''}${order ? ' data-order="1"' : ''}>✉ ${esc(order ? T.askOrder : T.ask)}</button>`;
  }
  // "Ask to cancel" (not sent yet) or "Ask to return" (sent) on the order page: the same locked
  // message, which also says what is asked and for which order. The seller's app shows it on that
  // order when the e-mail is the order's own (ui/src/lib/orderask.ts).
  const wants = () => { try { return JSON.parse(localStorage.getItem(WANTS) || '{}') || {}; } catch { return {}; } };
  function want(st, o) {
    const kind = o.cancelled || Number(o.refunded) > 0 ? '' : o.status === 'placed' ? 'cancel' : o.kind === 'physical' ? 'return' : '';
    if (!kind || !inboxOf(st)) return '';
    const T = S(), had = wants()[o.order_id];
    if (had && had.kind === kind) return `<p class="keep">↩ ${esc(T[kind === 'cancel' ? 'wAskedCancel' : 'wAskedReturn'].replace('{d}', new Date(had.at).toLocaleDateString(window.PCShop.lang())))} <a href="#/m/${esc(had.store)}/${esc(had.thread)}">${esc(T.mine)}</a></p>`;
    return `<button type="button" class="ghostbtn askbtn" data-ask="${esc(st.id)}" data-shop="${esc(st.name)}" data-inbox="${esc(inboxOf(st))}" data-item="${esc(o.product_id)}" data-title="${esc(o.title)}" data-order="1" data-want="${kind}" data-oid="${esc(o.order_id)}">↩ ${esc(T[kind === 'cancel' ? 'wCancel' : 'wReturn'])}</button>`;
  }
  function dialog(d) {
    const T = S(), W_ = d.want === 'cancel' ? 'Cancel' : d.want === 'return' ? 'Return' : '';
    const back = document.createElement('div');
    back.className = 'askback';
    back.innerHTML = `<form class="askdlg" role="dialog" aria-modal="true" aria-labelledby="askT" novalidate>
      <h2 id="askT">${esc(W_ ? T['w' + W_] : T.title.replace('{s}', d.shop))}</h2>
      ${d.title ? `<p class="askabout">${esc(T.about.replace('{t}', d.order ? `${T.order}: ${d.title}` : d.title))}</p>` : ''}
      ${W_ ? `<p class="askabout">${esc(T['w' + W_ + 'P'])}</p>` : ''}
      <label>${esc(T.name)}<input name="name" maxlength="80" autocomplete="name" required></label>
      <label>${esc(W_ ? T.wWhy : T.msg)}<textarea name="text" rows="${W_ ? 3 : 5}" maxlength="${W_ ? 1500 : MAX}"${W_ ? '' : ' required'}></textarea></label>
      <label>${esc(W_ ? T.wMail : T.email)}<input name="email" type="email" maxlength="200" autocomplete="email"><small>${esc(W_ ? T.wMailP : T.emailWhy)}</small></label>
      <label class="askchk"><input type="checkbox" name="tell" checked> <span>${esc(T.tell)}</span></label>
      <p class="asklock">🔒 ${esc(T.locked)}</p>
      <p class="askerr" role="alert"></p>
      <div class="askacts"><button type="button" class="ghostbtn" data-close>${esc(T.cancel)}</button><button class="btnp" type="submit">${esc(W_ ? T.wSend : T.send)}</button></div>
    </form>`;
    document.body.append(back);
    const f = back.querySelector('form'), err = back.querySelector('.askerr');
    const close = () => { back.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    back.addEventListener('click', e => { if (e.target === back || e.target.closest('[data-close]')) close(); });
    const prev = load().find(x => x.name) || {};
    f.name.value = prev.name || ''; f.email.value = prev.email || '';
    (prev.name ? f.text : f.name).focus();
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const why = f.text.value.trim(), email = f.email.value.trim();
      const text = W_ ? `${T['wHead' + W_].replace('{t}', () => d.title || '')}\n${why}`.trim() : why;
      if (W_ && !email) return (err.textContent = T.wNeedMail);
      if (!text) return (err.textContent = T.short);
      if (text.length > MAX) return (err.textContent = T.long);
      if (email && !EMAIL.test(email)) return (err.textContent = T.badMail);
      const btn = f.querySelector('[type=submit]');
      btn.disabled = true; btn.textContent = T.sending; err.textContent = '';
      // One key pair per shop: writing again to the same shop continues the same conversation.
      const had = load().find(x => x.store === d.ask && x.to === d.inbox);
      const c = had || { store: d.ask, to: d.inbox, shop: d.shop, sec: b64(nacl.box.keyPair().secretKey) };
      const plain = { v: 1, name: f.name.value.trim().slice(0, 80), email, text, lang: window.PCShop.lang(), item: d.item ? { id: d.item, title: d.title || '' } : null, order: !!d.order, ...(W_ ? { want: d.want, order_id: d.oid } : {}) };
      try {
        c.thread = await send(c, plain, f.tell.checked && email ? email : '');
        c.at = Date.now(); c.title = d.title || c.title || ''; c.name = plain.name; c.email = email;
        remember(c);
        if (W_) {
          try { localStorage.setItem(WANTS, JSON.stringify({ ...wants(), [d.oid]: { kind: d.want, at: c.at, store: c.store, thread: c.thread } })); } catch {}
          document.querySelector(`[data-oid="${CSS.escape(d.oid)}"]`)?.remove();
        }
        f.innerHTML = `<h2 id="askT">✓ ${esc(T.sent)}</h2><p>${esc(T.sentP)}</p>
          <div class="asklink"><input readonly value="${esc(linkOf(c))}" aria-label="${esc(T.copy)}"><button type="button" class="ghostbtn" data-copy>${esc(T.copy)}</button></div>
          <p class="asklock">${esc(T.keep)}</p>
          <div class="askacts"><a class="ghostbtn" href="#/m/${c.store}/${c.thread}">${esc(T.mine)}</a><button type="button" class="btnp" data-close>${esc(T.cancel)}</button></div>`;
        const cp = f.querySelector('[data-copy]');
        cp.addEventListener('click', () => { navigator.clipboard?.writeText(linkOf(c)).then(() => (cp.textContent = T.copied)).catch(() => f.querySelector('.asklink input').select()); });
        f.querySelector('a').addEventListener('click', close);
      } catch (x) {
        btn.disabled = false; btn.textContent = W_ ? T.wSend : T.send;
        err.textContent = x.message === 'slow' ? T.slow : T.err;
      }
    });
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-ask]');
    if (b) { e.preventDefault(); dialog({ ...b.dataset }); }
  });

  // ---- My messages ------------------------------------------------------------------------
  // Two columns on a wide screen: the conversations on the left, the open one on the right.
  function side(cur) {
    const T = S(), all = load();
    return `<aside class="askside"><h1>${esc(T.mine)}</h1>${all.length ? `<ul class="asklist">${all.map(c =>
      `<li><a href="#/m/${esc(c.store)}/${esc(c.thread)}"${c.thread === cur ? ' aria-current="page"' : ''}><i>${esc((c.shop || '?').trim().charAt(0).toUpperCase())}</i><b>${esc(c.shop || '')}</b><small>${new Date(c.at || 0).toLocaleDateString(window.PCShop.lang())}</small><span>${esc(c.title || '')}</span></a></li>`).join('')}</ul>`
      : `<p class="empty">${esc(T.none)}</p>`}</aside>`;
  }
  function list(main) {
    const T = S(), all = load();
    document.title = T.mine + ' · PeerCraft';
    main.innerHTML = all.length ? `<div class="askpage two listonly">${side('')}<section class="askmain"><div class="askpick">✉</div></section></div>` : `<div class="askpage">${side('')}</div>`;
  }
  async function thread(main, store, th, key) {
    const T = S();
    document.title = T.mine + ' · PeerCraft';
    if (!HASH.test(store) || !HASH.test(th)) { main.innerHTML = `<div class="askpage"><p class="empty">${esc(T.noKey)}</p></div>`; return; }
    let c = load().find(x => x.thread === th);
    if (key) {
      // Opened from the private link: keep the key in this browser, then drop it from the address bar.
      try {
        const sec = unurl64(key);
        if (sec.length !== 32) throw 0;
        c = { ...(c || {}), store, thread: th, sec: b64(sec), at: c?.at || Date.now() };
        remember(c);
      } catch { c = null; }
      history.replaceState(null, '', `#/m/${store}/${th}`);
    }
    if (!c || !c.sec) { main.innerHTML = `<div class="askpage"><h1>${esc(T.mine)}</h1><p class="empty">${esc(T.noKey)}</p></div>`; return; }
    main.innerHTML = `<div class="askpage two">${side(th)}<section class="askmain"><a class="back" href="#/messages">← ${esc(T.mine)}</a><h2><a href="#/s/${esc(store)}">${esc(c.shop || T.shop)}</a></h2>${c.title ? `<p class="askabout">${esc(c.title)}</p>` : ''}<div class="askmsgs"><div class="skel"></div></div></section></div>`;
    const me = b64(nacl.box.keyPair.fromSecretKey(unb64(c.sec)).publicKey);
    const call = window.PCShop.call;
    let mine = [], answers = [];
    try {
      const [sent, got, st] = await Promise.all([call('web_notes', { id: store, kind: 'web-msg' }), call('web_notes', { id: th, kind: 'web-reply' }), call('web_get_store', store).catch(() => null)]);
      for (const n of sent) {
        let env; try { env = JSON.parse(n.body); } catch { continue; }
        if (env.from !== me) continue;
        const p = open(env.n, env.c, env.to, c.sec);
        if (p) { mine.push({ at: n.created_at, text: p.text, me: 1 }); c.to = env.to; }
      }
      const keys = [...new Set([c.to, inboxOf(st)].filter(Boolean))];
      for (const n of got) {
        let env; try { env = JSON.parse(n.body); } catch { continue; }
        // The answer opens only with the shop's key: nobody else can write one that opens.
        const p = keys.map(k => open(env.n, env.c, k, c.sec)).find(Boolean);
        if (p) answers.push({ at: n.created_at, text: p.text });
      }
      if (st && st.name) c.shop = st.name;
      if (inboxOf(st)) c.to = inboxOf(st);
      remember(c);
    } catch { /* shown below as waiting */ }
    const all = [...mine, ...answers].sort((a, b) => a.at - b.at);
    const box = main.querySelector('.askmsgs');
    box.innerHTML = all.map(m => `<div class="askm${m.me ? ' me' : ''}"><small>${esc(m.me ? T.you : (c.shop || T.shop))} · ${new Date(m.at / 1000).toLocaleString(window.PCShop.lang())}</small><p>${esc(m.text)}</p></div>`).join('')
      + (answers.length ? '' : `<p class="muted">${esc(T.wait)}</p>`);
    if (c.to) {
      const b = document.createElement('div');
      b.innerHTML = `<button type="button" class="ghostbtn askbtn" data-ask="${esc(store)}" data-shop="${esc(c.shop || '')}" data-inbox="${esc(c.to)}">✉ ${esc(T.reply)}</button>`;
      main.querySelector('.askmain').append(b);
    }
  }
  function route(main, hash) {
    if (hash === '#/messages') { list(main); return true; }
    const m = hash.match(/^#\/m\/([A-Za-z0-9_-]+)\/([A-Za-z0-9_-]+)(?:\/([A-Za-z0-9_-]+))?$/);
    if (m) { thread(main, m[1], m[2], m[3]); return true; }
    return false;
  }
  window.PCAsk = { button, want, inboxOf, route, count: () => load().length, _seal: seal, _open: open };
})();
