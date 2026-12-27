// Gift cards for one shop (web/src/giftcard.js): buy one on the shop's own Stripe page, get a code,
// and pay with it later in the same shop. The money goes to the shop when the card is bought.
//
//   #/gift/<shop>   buy a card     #/gift/done?gift=<Stripe session>   the code after paying
//   #/gift          what is left on a card
// Needs window.PCShop = {call, lang, esc, money} from index.html.
(function () {
  const W = {
    en: { btn: 'Gift card', title: 'Gift card for {s}', lead: 'Give someone something from {s}. They choose what they like and pay with the code at checkout.',
      amount: 'Amount', forWho: 'Who is it for?', me: 'Me (send the code to my e-mail)', other: 'Someone else (we e-mail it to them)', toName: 'Their name', toEmail: 'Their e-mail',
      fromName: 'Your name (they see it)', note: 'A note for them (optional)', email: 'Your e-mail (for the receipt)', pay: 'Pay {n}', paying: 'Opening the payment…',
      rules: 'Paid to the shop on its own Stripe page. The card never expires and has no fees. It can only be used in this shop.', off: "This shop doesn't sell gift cards right now.",
      err: 'Something went wrong. Please try again.', bad: 'Please fill in the e-mail addresses.', doneT: 'Your gift card', wait: 'Waiting for the payment to be confirmed…', slow: 'The payment is still being confirmed. The code will also arrive by e-mail in a few minutes.',
      code: 'Code', worth: 'Worth {n}', sentTo: 'We e-mailed it to {e}.', useIt: 'To use it: pick something in the shop and type the code at checkout.', visit: 'Visit the shop',
      checkT: 'Gift card balance', checkP: 'Type a gift card code to see what is left on it.', check: 'Check', left: '{n} left of {m}', none: 'No gift card with this code.',
      field: 'Gift card code (optional)', fieldBad: 'This gift card can\'t be used here (another shop or currency, or nothing left).', paidGift: 'Paid with a gift card', paidPart: 'Gift card used: {n}' },
    tr: { btn: 'Hediye kartı', title: '{s} hediye kartı', lead: '{s} dükkânından birine hediye ver. O kişi beğendiğini seçer ve ödemede kodu yazar.',
      amount: 'Tutar', forWho: 'Kimin için?', me: 'Benim için (kodu e-postama gönder)', other: 'Başkası için (ona e-postayla göndeririz)', toName: 'Onun adı', toEmail: 'Onun e-postası',
      fromName: 'Senin adın (o görür)', note: 'Ona bir not (isteğe bağlı)', email: 'E-postan (makbuz için)', pay: '{n} öde', paying: 'Ödeme açılıyor…',
      rules: 'Para dükkânın kendi Stripe sayfasında dükkâna ödenir. Kartın süresi dolmaz, ücreti yoktur. Sadece bu dükkânda kullanılır.', off: 'Bu dükkân şu an hediye kartı satmıyor.',
      err: 'Bir sorun oldu. Lütfen tekrar dene.', bad: 'Lütfen e-posta adreslerini yaz.', doneT: 'Hediye kartın', wait: 'Ödemenin onayı bekleniyor…', slow: 'Ödeme hâlâ onaylanıyor. Kod birkaç dakika içinde e-postayla da gelecek.',
      code: 'Kod', worth: 'Değeri {n}', sentTo: '{e} adresine e-postayla gönderdik.', useIt: 'Kullanmak için: dükkândan bir şey seç ve ödemede kodu yaz.', visit: 'Dükkâna git',
      checkT: 'Hediye kartı bakiyesi', checkP: 'Kartta ne kaldığını görmek için kodu yaz.', check: 'Bak', left: '{m} tutarın {n} kaldı', none: 'Bu kodla bir hediye kartı yok.',
      field: 'Hediye kartı kodu (isteğe bağlı)', fieldBad: 'Bu hediye kartı burada kullanılamaz (başka dükkân veya para birimi, ya da bakiye kalmamış).', paidGift: 'Hediye kartıyla ödendi', paidPart: 'Kullanılan hediye kartı: {n}' },
    fr: { btn: 'Carte-cadeau', title: 'Carte-cadeau pour {s}', lead: 'Offrez un article de {s}. La personne choisit ce qu\'elle aime et paie avec le code.',
      amount: 'Montant', forWho: 'Pour qui?', me: 'Pour moi (code envoyé à mon e-mail)', other: 'Pour quelqu\'un d\'autre (nous lui envoyons par e-mail)', toName: 'Son nom', toEmail: 'Son e-mail',
      fromName: 'Votre nom (visible par la personne)', note: 'Un mot pour la personne (facultatif)', email: 'Votre e-mail (pour le reçu)', pay: 'Payer {n}', paying: 'Ouverture du paiement…',
      rules: 'Payée à la boutique sur sa propre page Stripe. La carte n\'expire jamais et n\'a aucuns frais. Elle ne sert que dans cette boutique.', off: 'Cette boutique ne vend pas de cartes-cadeaux pour le moment.',
      err: 'Un problème est survenu. Réessayez.', bad: 'Indiquez les adresses e-mail.', doneT: 'Votre carte-cadeau', wait: 'Confirmation du paiement…', slow: 'Le paiement est encore en cours de confirmation. Le code arrivera aussi par e-mail dans quelques minutes.',
      code: 'Code', worth: 'Valeur {n}', sentTo: 'Envoyée par e-mail à {e}.', useIt: 'Pour l\'utiliser : choisir un article et entrer le code au paiement.', visit: 'Voir la boutique',
      checkT: 'Solde d\'une carte-cadeau', checkP: 'Entrez un code pour voir ce qu\'il reste.', check: 'Vérifier', left: 'Il reste {n} sur {m}', none: 'Aucune carte-cadeau avec ce code.',
      field: 'Code de carte-cadeau (facultatif)', fieldBad: 'Cette carte-cadeau ne peut pas servir ici (autre boutique ou devise, ou solde épuisé).', paidGift: 'Payé avec une carte-cadeau', paidPart: 'Carte-cadeau utilisée : {n}' },
    de: { btn: 'Geschenkkarte', title: 'Geschenkkarte für {s}', lead: 'Verschenke etwas von {s}. Die Person wählt selbst aus und zahlt mit dem Code.',
      amount: 'Betrag', forWho: 'Für wen?', me: 'Für mich (Code an meine E-Mail)', other: 'Für jemand anderen (wir schicken sie per E-Mail)', toName: 'Name', toEmail: 'E-Mail der Person',
      fromName: 'Dein Name (sichtbar)', note: 'Eine Nachricht (optional)', email: 'Deine E-Mail (für die Quittung)', pay: '{n} bezahlen', paying: 'Zahlung wird geöffnet…',
      rules: 'Bezahlt an den Shop auf seiner eigenen Stripe-Seite. Die Karte läuft nie ab und kostet keine Gebühren. Nur in diesem Shop gültig.', off: 'Dieser Shop verkauft gerade keine Geschenkkarten.',
      err: 'Etwas ist schiefgelaufen. Bitte erneut versuchen.', bad: 'Bitte E-Mail-Adressen angeben.', doneT: 'Deine Geschenkkarte', wait: 'Zahlung wird bestätigt…', slow: 'Die Zahlung wird noch bestätigt. Der Code kommt in ein paar Minuten auch per E-Mail.',
      code: 'Code', worth: 'Wert {n}', sentTo: 'Per E-Mail an {e} geschickt.', useIt: 'So geht\'s: etwas im Shop auswählen und an der Kasse den Code eingeben.', visit: 'Zum Shop',
      checkT: 'Guthaben einer Geschenkkarte', checkP: 'Gib einen Code ein, um das Restguthaben zu sehen.', check: 'Prüfen', left: 'Noch {n} von {m}', none: 'Keine Geschenkkarte mit diesem Code.',
      field: 'Geschenkkarten-Code (optional)', fieldBad: 'Diese Geschenkkarte gilt hier nicht (anderer Shop oder Währung, oder kein Guthaben).', paidGift: 'Mit Geschenkkarte bezahlt', paidPart: 'Geschenkkarte eingelöst: {n}' },
    es: { btn: 'Tarjeta regalo', title: 'Tarjeta regalo de {s}', lead: 'Regala algo de {s}. La persona elige lo que quiera y paga con el código.',
      amount: 'Importe', forWho: '¿Para quién?', me: 'Para mí (enviar el código a mi e-mail)', other: 'Para otra persona (se lo enviamos por e-mail)', toName: 'Su nombre', toEmail: 'Su e-mail',
      fromName: 'Tu nombre (lo verá)', note: 'Un mensaje (opcional)', email: 'Tu e-mail (para el recibo)', pay: 'Pagar {n}', paying: 'Abriendo el pago…',
      rules: 'Se paga a la tienda en su propia página de Stripe. La tarjeta no caduca y no tiene comisiones. Solo sirve en esta tienda.', off: 'Esta tienda no vende tarjetas regalo ahora mismo.',
      err: 'Algo salió mal. Inténtalo de nuevo.', bad: 'Escribe las direcciones de e-mail.', doneT: 'Tu tarjeta regalo', wait: 'Confirmando el pago…', slow: 'El pago aún se está confirmando. El código también llegará por e-mail en unos minutos.',
      code: 'Código', worth: 'Vale {n}', sentTo: 'Enviada por e-mail a {e}.', useIt: 'Para usarla: elige algo en la tienda y escribe el código al pagar.', visit: 'Ver la tienda',
      checkT: 'Saldo de una tarjeta regalo', checkP: 'Escribe un código para ver cuánto queda.', check: 'Ver', left: 'Quedan {n} de {m}', none: 'No hay ninguna tarjeta regalo con este código.',
      field: 'Código de tarjeta regalo (opcional)', fieldBad: 'Esta tarjeta regalo no sirve aquí (otra tienda o moneda, o sin saldo).', paidGift: 'Pagado con tarjeta regalo', paidPart: 'Tarjeta regalo usada: {n}' },
  };
  const S = () => Object.assign({}, W.en, W[window.PCShop.lang()] || {});
  const esc = s => window.PCShop.esc(s);
  const money = (cents, cur) => window.PCShop.money((cents / 100).toFixed(2), cur);
  const EMAIL = /^[^\s@<>"]{1,64}@[^\s@<>"]{1,190}\.[A-Za-z]{2,24}$/;
  const KEY = 'pc-gift';
  const on = look => !!(look && look.gift && look.gift.on && (look.gift.amounts || []).length);

  /** The shop page's button, when the shop sells gift cards. */
  const shopButton = (st, look) => (on(look) ? `<a class="ghostbtn" href="#/gift/${encodeURIComponent(st.id)}">🎁 ${esc(S().btn)}</a>` : '');

  async function buyPage(main, store) {
    const T = S();
    main.innerHTML = `<div class="order giftpage"><div class="skel" style="height:200px"></div></div>`;
    const box = main.querySelector('.giftpage');
    let st = null, look = null;
    try { st = await window.PCShop.call('web_get_store', store); look = (await (await fetch('/api/shop/look/' + encodeURIComponent(store))).json()).look; } catch {}
    const conn = await fetch('/api/stripe/connect/' + encodeURIComponent(store)).then(r => r.json()).catch(() => ({}));
    if (!st || !on(look) || !conn.connected || st.vacation) { box.innerHTML = `<a class="back" href="#/s/${encodeURIComponent(store)}">←</a><div class="empty">${esc(T.off)}</div>`; return; }
    const cur = st.currency, amounts = look.gift.amounts;
    document.title = T.title.replace('{s}', st.name) + ' · PeerCraft';
    box.innerHTML = `<a class="back" href="#/s/${encodeURIComponent(store)}">← ${esc(st.name)}</a>
      <h1>🎁 ${esc(T.title.replace('{s}', st.name))}</h1><p>${esc(T.lead.replace('{s}', st.name))}</p>
      <form class="co" id="giftForm" novalidate>
        <fieldset><legend>${esc(T.amount)}</legend>${amounts.map((a, i) => `<label class="opt"><input type="radio" name="a" value="${a}" ${i ? '' : 'checked'}> ${esc(money(a, cur))}</label>`).join('')}</fieldset>
        <fieldset style="flex-direction:column"><legend>${esc(T.forWho)}</legend>
          <label class="opt"><input type="radio" name="w" value="me" checked> ${esc(T.me)}</label>
          <label class="opt"><input type="radio" name="w" value="other"> ${esc(T.other)}</label></fieldset>
        <div id="giftOther" hidden>
          <label><span>${esc(T.toName)}</span><input name="to_name" maxlength="80"></label>
          <label><span>${esc(T.toEmail)}</span><input type="email" name="to_email" maxlength="200"></label>
          <label><span>${esc(T.fromName)}</span><input name="from_name" maxlength="80"></label>
          <label><span>${esc(T.note)}</span><textarea name="note" rows="3" maxlength="500"></textarea></label></div>
        <label><span>${esc(T.email)}</span><input type="email" name="email" autocomplete="email" required maxlength="200"></label>
        <p class="shop">${esc(T.rules)}</p>
        <p class="msg" id="giftMsg" role="alert" hidden></p>
        <button class="buy" type="submit"></button></form>`;
    const f = box.querySelector('#giftForm'), btn = f.querySelector('button'), other = box.querySelector('#giftOther');
    const upd = () => { const a = Number(f.querySelector('[name=a]:checked').value); btn.textContent = T.pay.replace('{n}', money(a, cur)); other.hidden = f.querySelector('[name=w]:checked').value !== 'other'; };
    f.addEventListener('change', upd); upd();
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const m = box.querySelector('#giftMsg'); m.hidden = true;
      const forOther = !other.hidden, email = f.email.value.trim(), to = forOther ? f.to_email.value.trim() : '';
      if (!EMAIL.test(email) || (forOther && !EMAIL.test(to))) { m.textContent = T.bad; m.hidden = false; return; }
      btn.disabled = true; btn.textContent = T.paying;
      try {
        const r = await fetch('/api/gift/buy', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({store, amount: Number(f.querySelector('[name=a]:checked').value),
          email, to_email: to, to_name: forOther ? f.to_name.value.trim() : '', from_name: forOther ? f.from_name.value.trim() : '', note: forOther ? f.note.value.trim() : '', lang: window.PCShop.lang()})});
        const j = await r.json();
        if (r.ok && /^https:\/\/checkout\.stripe\.com\//.test(j.url || '')) { location.href = j.url; return; }
      } catch {}
      m.textContent = T.err; m.hidden = false; btn.disabled = false; upd();
    });
  }

  async function donePage(main) {
    const T = S(), sid = new URLSearchParams(location.search).get('gift') || '';
    main.innerHTML = `<div class="order"><h1>🎁 ${esc(T.doneT)}</h1><p class="stat" id="giftWait">${esc(T.wait)}</p><div id="giftCard"></div></div>`;
    for (let i = 0; i < 20; i++) {
      let j = null;
      try { j = await (await fetch('/api/gift/session/' + encodeURIComponent(sid))).json(); } catch {}
      if (j && j.ready) {
        main.querySelector('#giftWait').remove();
        main.querySelector('#giftCard').innerHTML = `<dl><dt>${esc(T.code)}</dt><dd style="font-size:22px;letter-spacing:2px;font-family:ui-monospace,monospace">${esc(j.code)}</dd>
          <dt></dt><dd>${esc(T.worth.replace('{n}', money(j.amount, j.cur)))}</dd></dl>
          ${j.sent_to ? `<p>${esc(T.sentTo.replace('{e}', j.sent_to))}</p>` : ''}<p>${esc(T.useIt)}</p>
          <a class="buy" href="#/s/${encodeURIComponent(j.store)}">${esc(T.visit)}${j.name ? ' · ' + esc(j.name) : ''}</a>`;
        return;
      }
      await new Promise(r => setTimeout(r, 2500));
    }
    const w = main.querySelector('#giftWait'); if (w) w.textContent = T.slow;
  }

  function checkPage(main) {
    const T = S();
    main.innerHTML = `<div class="order"><h1>🎁 ${esc(T.checkT)}</h1><p>${esc(T.checkP)}</p>
      <form class="co" id="gcCheck"><label><span>${esc(T.code)}</span><input name="code" maxlength="24" autocomplete="off" spellcheck="false" style="text-transform:uppercase"></label>
      <button class="buy" type="submit">${esc(T.check)}</button><p class="shop" id="gcOut" aria-live="polite"></p></form></div>`;
    const f = main.querySelector('#gcCheck');
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const out = main.querySelector('#gcOut'); out.textContent = '…';
      try {
        const r = await fetch('/api/gift/check', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({code: f.code.value})});
        const j = await r.json();
        out.innerHTML = r.ok && j.ok ? `${esc(T.left.replace('{n}', money(j.balance, j.cur)).replace('{m}', money(j.amount, j.cur)))} · <a href="#/s/${encodeURIComponent(j.store)}">${esc(T.visit)}</a>` : esc(T.none);
      } catch { out.textContent = T.err; }
    });
  }

  /** The "gift card code" box for a card checkout (shown when the shop sells gift cards). */
  const field = () => `<label class="gcfield" hidden><span>${esc(S().field)}</span><input type="text" name="gcard" maxlength="24" autocomplete="off" spellcheck="false" style="text-transform:uppercase;max-width:260px"></label>`;
  /** Shows the box in this form when the shop sells gift cards. */
  async function offer(form, storeId) {
    const el = form && form.querySelector('.gcfield'); if (!el) return;
    try { const look = (await (await fetch('/api/shop/look/' + encodeURIComponent(storeId))).json()).look; el.dataset.ok = on(look) ? '1' : ''; } catch {}
    show(form, el.dataset.auto === '1');
  }
  /** Only for card payments on the shop's Stripe page (`auto`), and only when the shop sells cards. */
  function show(form, auto) {
    const el = form && form.querySelector('.gcfield'); if (!el) return;
    el.dataset.auto = auto ? '1' : '';
    el.hidden = !(auto && el.dataset.ok === '1');
  }
  /** Keeps what was typed for the payment step (/api/stripe/checkout), or forgets it. */
  function keep(form) {
    const v = form && form.gcard && !form.gcard.closest('[hidden]') ? form.gcard.value.trim() : '';
    try { if (v) sessionStorage.setItem(KEY, v); else sessionStorage.removeItem(KEY); } catch {}
  }
  const typed = () => { try { return sessionStorage.getItem(KEY) || ''; } catch { return ''; } };
  const forget = () => { try { sessionStorage.removeItem(KEY); } catch {} };

  function route(main, hash) {
    if (hash === '#/gift') { checkPage(main); return true; }
    if (hash === '#/gift/done') { donePage(main); return true; }
    const m = hash.match(/^#\/gift\/([A-Za-z0-9_-]{20,120})$/);
    if (m) { buyPage(main, m[1]); return true; }
    return false;
  }
  window.PCGift = { shopButton, route, field, offer, show, keep, typed, forget, S };
})();
