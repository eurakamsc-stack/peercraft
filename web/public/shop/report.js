// "Report this listing / shop" for website visitors (no account needed). The report goes to
// peer-craft.com/api/guard/report (src/guard.js): the owner gets an e-mail and sees it in the
// owner panel. A report of child abuse hides the listing and its shop at once until the owner looks.
//
// Needs window.PCShop = {lang, esc} from index.html. Uses the ask.js dialog styles.
(function () {
  const R = ['child', 'sexual', 'weapons', 'drugs', 'money', 'documents', 'fakes', 'hacking', 'hate', 'dangerous', 'lawbreaking', 'privacy', 'wildlife', 'tobacco', 'human', 'other'];
  const W = {
    en: { item: 'Report this listing', shop: 'Report this shop', title: 'Report to PeerCraft', why: 'What is wrong?', pick: 'Choose a reason', note: 'Anything to add? (optional)',
      noteHelp: 'Do not write card numbers or addresses.', send: 'Send report', close: 'Close', done: 'Thank you. PeerCraft will look at it.', err: 'The report could not be sent. Try again later.', slow: 'Too many reports from here today.',
      childHelp: 'If a child is in danger, call the police now (911 in Canada and the US). Do not download, save or share the pictures. You can also report to Cybertip.ca (Canada) or the NCMEC CyberTipline (US).',
      r: { child: 'It may sexually exploit a child', sexual: 'Sexual or pornographic content', weapons: 'Weapons, ammunition or explosives', drugs: 'Drugs or medicines',
        money: 'Fraud, stolen cards or accounts, fake money', documents: 'Fake documents (ID, passport)', fakes: 'Fake brand goods or stolen goods', hacking: 'Hacking or harmful software',
        hate: 'Hate, violence or self-harm', dangerous: 'Dangerous item (flammable, loose batteries…)', lawbreaking: 'Helps break the law (spy camera, lock picks, fake badge or papers)', privacy: 'Personal data or private photos', wildlife: 'Parts of protected animals (ivory…)', tobacco: 'Tobacco or vapes', human: 'Human remains', other: 'Something else that breaks the rules' } },
    tr: { item: 'Bu ilanı şikâyet et', shop: 'Bu dükkânı şikâyet et', title: "PeerCraft'a bildir", why: 'Sorun ne?', pick: 'Bir neden seç', note: 'Eklemek istediğin bir şey var mı? (isteğe bağlı)',
      noteHelp: 'Kart numarası veya adres yazma.', send: 'Bildirimi gönder', close: 'Kapat', done: 'Teşekkürler. PeerCraft buna bakacak.', err: 'Bildirim gönderilemedi. Biraz sonra tekrar dene.', slow: 'Bugün buradan çok fazla bildirim gönderildi.',
      childHelp: "Bir çocuk tehlikedeyse hemen polisi ara (Türkiye'de 112, Kanada ve ABD'de 911). Resimleri indirme, kaydetme, kimseyle paylaşma. Kanada'da Cybertip.ca'ya da bildirebilirsin.",
      r: { child: 'Bir çocuğu cinsel olarak istismar ediyor olabilir', sexual: 'Cinsel veya pornografik içerik', weapons: 'Silah, mermi veya patlayıcı', drugs: 'Uyuşturucu veya ilaç',
        money: 'Dolandırıcılık, çalıntı kart veya hesap, sahte para', documents: 'Sahte belge (kimlik, pasaport)', fakes: 'Sahte marka veya çalıntı mal', hacking: 'Bilgisayar korsanlığı veya zararlı yazılım',
        hate: 'Nefret, şiddet veya kendine zarar', dangerous: 'Tehlikeli ürün (yanıcı, gevşek pil…)', lawbreaking: 'Suça yardım (gizli kamera, maymuncuk, sahte rozet veya belge)', privacy: 'Kişisel bilgi veya izinsiz fotoğraf', wildlife: 'Korunan hayvan parçaları (fildişi…)', tobacco: 'Tütün veya elektronik sigara', human: 'İnsan kalıntısı', other: 'Kurallara aykırı başka bir şey' } },
    fr: { item: 'Signaler cette annonce', shop: 'Signaler cette boutique', title: 'Signaler à PeerCraft', why: "Quel est le problème ?", pick: 'Choisissez une raison', note: 'Quelque chose à ajouter ? (facultatif)',
      noteHelp: "N'écrivez ni numéro de carte ni adresse.", send: 'Envoyer le signalement', close: 'Fermer', done: 'Merci. PeerCraft va regarder.', err: "Le signalement n'a pas pu être envoyé. Réessayez plus tard.", slow: "Trop de signalements d'ici aujourd'hui.",
      childHelp: "Si un enfant est en danger, appelez la police tout de suite (911 au Canada et aux États-Unis). Ne téléchargez, n'enregistrez et ne partagez pas les images. Vous pouvez aussi signaler à Cybertip.ca.",
      r: { child: 'Cela peut exploiter sexuellement un enfant', sexual: 'Contenu sexuel ou pornographique', weapons: 'Armes, munitions ou explosifs', drugs: 'Drogues ou médicaments',
        money: 'Fraude, cartes ou comptes volés, fausse monnaie', documents: "Faux documents (pièce d'identité, passeport)", fakes: 'Contrefaçons ou objets volés', hacking: 'Piratage ou logiciel malveillant',
        hate: 'Haine, violence ou automutilation', dangerous: 'Produit dangereux (inflammable, piles en vrac…)', lawbreaking: 'Aide à enfreindre la loi (caméra espion, crochets, faux insigne ou papiers)', privacy: 'Données personnelles ou photos privées', wildlife: "Parties d'animaux protégés (ivoire…)", tobacco: 'Tabac ou vapoteuses', human: 'Restes humains', other: 'Autre chose contraire aux règles' } },
    de: { item: 'Dieses Angebot melden', shop: 'Diesen Shop melden', title: 'An PeerCraft melden', why: 'Was ist das Problem?', pick: 'Grund wählen', note: 'Möchtest du etwas hinzufügen? (optional)',
      noteHelp: 'Keine Kartennummern oder Adressen.', send: 'Meldung senden', close: 'Schließen', done: 'Danke. PeerCraft sieht es sich an.', err: 'Die Meldung konnte nicht gesendet werden.', slow: 'Heute zu viele Meldungen von hier.',
      childHelp: 'Ist ein Kind in Gefahr, ruf sofort die Polizei (110 in Deutschland, 911 in Kanada und den USA). Bilder nicht herunterladen, speichern oder teilen.',
      r: { child: 'Es könnte ein Kind sexuell ausbeuten', sexual: 'Sexuelle oder pornografische Inhalte', weapons: 'Waffen, Munition oder Sprengstoff', drugs: 'Drogen oder Medikamente',
        money: 'Betrug, gestohlene Karten oder Konten, Falschgeld', documents: 'Gefälschte Dokumente', fakes: 'Fälschungen oder gestohlene Ware', hacking: 'Hacking oder Schadsoftware',
        hate: 'Hass, Gewalt oder Selbstverletzung', dangerous: 'Gefährlicher Artikel (brennbar, lose Akkus…)', lawbreaking: 'Hilft beim Gesetzesbruch (Spionagekamera, Dietriche, falsche Abzeichen oder Papiere)', privacy: 'Persönliche Daten oder private Fotos', wildlife: 'Teile geschützter Tiere (Elfenbein…)', tobacco: 'Tabak oder E-Zigaretten', human: 'Menschliche Überreste', other: 'Etwas anderes gegen die Regeln' } },
    es: { item: 'Denunciar este anuncio', shop: 'Denunciar esta tienda', title: 'Avisar a PeerCraft', why: '¿Cuál es el problema?', pick: 'Elige un motivo', note: '¿Algo que añadir? (opcional)',
      noteHelp: 'No escribas números de tarjeta ni direcciones.', send: 'Enviar aviso', close: 'Cerrar', done: 'Gracias. PeerCraft lo revisará.', err: 'No se pudo enviar el aviso.', slow: 'Demasiados avisos desde aquí hoy.',
      childHelp: 'Si un niño está en peligro, llama a la policía ahora (112 en España, 911 en Canadá y EE. UU.). No descargues, guardes ni compartas las imágenes.',
      r: { child: 'Puede explotar sexualmente a un menor', sexual: 'Contenido sexual o pornográfico', weapons: 'Armas, munición o explosivos', drugs: 'Drogas o medicamentos',
        money: 'Fraude, tarjetas o cuentas robadas, dinero falso', documents: 'Documentos falsos', fakes: 'Falsificaciones u objetos robados', hacking: 'Hackeo o software dañino',
        hate: 'Odio, violencia o autolesión', dangerous: 'Artículo peligroso (inflamable, baterías sueltas…)', lawbreaking: 'Ayuda a infringir la ley (cámara espía, ganzúas, placa o papeles falsos)', privacy: 'Datos personales o fotos privadas', wildlife: 'Partes de animales protegidos (marfil…)', tobacco: 'Tabaco o vapeadores', human: 'Restos humanos', other: 'Otra cosa contra las reglas' } },
  };
  const S = () => { const l = window.PCShop.lang(); const b = W[l] || W.en; return { ...W.en, ...b, r: { ...W.en.r, ...b.r } }; };
  const esc = s => window.PCShop.esc(s);

  function button(kind, id) {
    if (!/^uhCkk[A-Za-z0-9_-]{48}$/.test(id || '')) return '';
    const T = S();
    return `<button type="button" class="reportlink" data-report="${kind === 'shop' ? 'shop' : 'item'}" data-id="${esc(id)}">⚑ ${esc(kind === 'shop' ? T.shop : T.item)}</button>`;
  }
  function dialog(kind, id) {
    const T = S();
    const back = document.createElement('div');
    back.className = 'askback';
    back.innerHTML = `<form class="askdlg" role="dialog" aria-modal="true" aria-labelledby="repT" novalidate>
      <h2 id="repT">${esc(T.title)}</h2>
      <label>${esc(T.why)}<select name="reason" required><option value="">${esc(T.pick)}</option>${R.map(r => `<option value="${r}">${esc(T.r[r])}</option>`).join('')}</select></label>
      <p class="repchild" hidden>${esc(T.childHelp)} <a href="https://www.cybertip.ca/" target="_blank" rel="noopener">Cybertip.ca</a> · <a href="https://report.cybertip.org/" target="_blank" rel="noopener">CyberTipline</a></p>
      <label>${esc(T.note)}<textarea name="text" rows="3" maxlength="1000"></textarea><small>${esc(T.noteHelp)}</small></label>
      <p class="askerr" role="alert"></p>
      <div class="askacts"><button type="button" class="ghostbtn" data-close>${esc(T.close)}</button><button class="btnp" type="submit">${esc(T.send)}</button></div>
    </form>`;
    document.body.append(back);
    const f = back.querySelector('form'), err = back.querySelector('.askerr');
    const close = () => { back.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    back.addEventListener('click', e => { if (e.target === back || e.target.closest('[data-close]')) close(); });
    f.reason.addEventListener('change', () => { back.querySelector('.repchild').hidden = f.reason.value !== 'child'; });
    f.reason.focus();
    f.addEventListener('submit', async e => {
      e.preventDefault();
      if (!f.reason.value) return (err.textContent = T.pick);
      const btn = f.querySelector('[type=submit]');
      btn.disabled = true; err.textContent = '';
      try {
        const r = await fetch('/api/guard/report', { method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ kind, id, reason: f.reason.value, text: f.text.value.trim() }) });
        if (r.status === 429) throw new Error('slow');
        if (!r.ok) throw new Error('err');
        const child = f.reason.value === 'child';
        f.innerHTML = `<h2 id="repT">✓ ${esc(T.done)}</h2>${child ? `<p>${esc(T.childHelp)}</p>` : ''}<div class="askacts"><button type="button" class="btnp" data-close>${esc(T.close)}</button></div>`;
      } catch (x) {
        btn.disabled = false;
        err.textContent = x.message === 'slow' ? T.slow : T.err;
      }
    });
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-report]');
    if (b) { e.preventDefault(); dialog(b.dataset.report, b.dataset.id); }
  });
  window.PCReport = { button };
})();
