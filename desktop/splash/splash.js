// PeerCraft's opening window: name, mark and plain words on top of Kangaroo's own pages.
// kangaroo-patch.mjs puts this in every splash page; Kangaroo's scripts keep doing the work.
(() => {
  const EN = {
    'Enter password': 'Welcome back',
    password: 'Your password',
    Launch: 'Open',
    'Wrong Password.': 'That password is not right. Try again.',
    'ERROR: Failed to launch Holochain.': 'PeerCraft could not start. Close it and open it again.',
    Setup: 'Do you want a password?',
    '~choose': 'A password protects your shop if someone else uses this computer.',
    'The password will be used to encrypt your data locally on your device.': 'You type it each time you open PeerCraft. Nobody can reset it, not even us.',
    'A password cannot be added, changed or removed later.': 'You cannot change this choice later.',
    'Setup With Password': 'Use a password',
    'Setup Without Password': 'Continue without one',
    'Choose a password': 'Choose a password',
    'This password will be used to encrypt your data and private keys on your device.': 'It protects your shop on this computer.',
    'It cannot be reset and is not backed up by any central authority.': 'Write it down. Nobody can reset it, not even us.',
    'If you forget it you lose access to your data': 'If you forget it, you lose your shop on this computer.',
    Continue: 'Continue',
    'Confirm password': 'Type it once more',
    "Passwords don't match!": 'The two passwords are not the same.',
    '< previous step': '← Back',
    'I understood that I cannot reset this password because there is no central authority storing it for me and that': 'I understand that nobody can reset this password and that',
    'I will lose access to my data if I forget it': 'I lose my shop on this computer if I forget it',
    'Loading...': 'Opening…',
    'Setting up Holochain...': 'Getting ready…',
    'Initializing lair keystore...': 'Making your keys…',
    'Starting lair keystore...': 'Unlocking…',
    'Starting Holochain...': 'Opening your shop…',
    'Bringing your shop back...': 'Bringing your shop back. This can take a few minutes…',
    'Licensed under the Cryptographic Autonomy License v1.0': 'Cryptographic Autonomy License v1.0',
    '~hint': 'The first time can take a minute or two.',
    '~version': 'version',
  };
  const TR = {
    'Enter password': 'Tekrar hoş geldin',
    password: 'Şifren',
    Launch: 'Aç',
    'Wrong Password.': 'Şifre doğru değil. Tekrar dene.',
    'ERROR: Failed to launch Holochain.': 'PeerCraft açılamadı. Kapatıp yeniden aç.',
    Setup: 'Şifre koymak ister misin?',
    '~choose': 'Bu bilgisayarı başkası da kullanıyorsa şifre dükkânını korur.',
    'The password will be used to encrypt your data locally on your device.': "PeerCraft'ı her açışta yazarsın. Onu kimse sıfırlayamaz, biz bile.",
    'A password cannot be added, changed or removed later.': 'Bu seçimi sonra değiştiremezsin.',
    'Setup With Password': 'Şifre koy',
    'Setup Without Password': 'Şifresiz devam et',
    'Choose a password': 'Bir şifre seç',
    'This password will be used to encrypt your data and private keys on your device.': 'Bu bilgisayardaki dükkânını korur.',
    'It cannot be reset and is not backed up by any central authority.': 'Bir yere yaz. Onu kimse sıfırlayamaz, biz bile.',
    'If you forget it you lose access to your data': 'Unutursan bu bilgisayardaki dükkânını kaybedersin.',
    Continue: 'Devam et',
    'Confirm password': 'Bir kez daha yaz',
    "Passwords don't match!": 'İki şifre aynı değil.',
    '< previous step': '← Geri',
    'I understood that I cannot reset this password because there is no central authority storing it for me and that': 'Bu şifreyi kimsenin sıfırlayamayacağını anladım.',
    'I will lose access to my data if I forget it': 'Unutursam bu bilgisayardaki dükkânımı kaybederim',
    'Loading...': 'Açılıyor…',
    'Setting up Holochain...': 'Hazırlanıyor…',
    'Initializing lair keystore...': 'Anahtarların hazırlanıyor…',
    'Starting lair keystore...': 'Kilit açılıyor…',
    'Starting Holochain...': 'Dükkânın açılıyor…',
    'Bringing your shop back...': 'Dükkânın geri geliyor. Birkaç dakika sürebilir…',
    'Licensed under the Cryptographic Autonomy License v1.0': 'Cryptographic Autonomy License v1.0',
    '~hint': 'İlk açılış bir iki dakika sürebilir.',
    '~version': 'sürüm',
  };
  const FR = {
    'Enter password': 'Heureux de vous revoir',
    password: 'Votre mot de passe',
    Launch: 'Ouvrir',
    'Wrong Password.': "Ce mot de passe n'est pas le bon. Réessayez.",
    'ERROR: Failed to launch Holochain.': "PeerCraft n'a pas pu démarrer. Fermez-le puis rouvrez-le.",
    Setup: 'Voulez-vous un mot de passe ?',
    '~choose': "Il protège votre boutique si quelqu'un d'autre utilise cet ordinateur.",
    'The password will be used to encrypt your data locally on your device.': 'Vous le tapez à chaque ouverture. Personne ne peut le réinitialiser, pas même nous.',
    'A password cannot be added, changed or removed later.': 'Vous ne pourrez pas changer ce choix plus tard.',
    'Setup With Password': 'Mettre un mot de passe',
    'Setup Without Password': 'Continuer sans',
    'Choose a password': 'Choisissez un mot de passe',
    'This password will be used to encrypt your data and private keys on your device.': 'Il protège votre boutique sur cet ordinateur.',
    'It cannot be reset and is not backed up by any central authority.': 'Notez-le. Personne ne peut le réinitialiser, pas même nous.',
    'If you forget it you lose access to your data': "Si vous l'oubliez, vous perdez votre boutique sur cet ordinateur.",
    Continue: 'Continuer',
    'Confirm password': 'Tapez-le encore une fois',
    "Passwords don't match!": 'Les deux mots de passe sont différents.',
    '< previous step': '← Retour',
    'I understood that I cannot reset this password because there is no central authority storing it for me and that': 'Je comprends que personne ne peut réinitialiser ce mot de passe et que',
    'I will lose access to my data if I forget it': "je perds ma boutique sur cet ordinateur si je l'oublie",
    'Loading...': 'Ouverture…',
    'Setting up Holochain...': 'Préparation…',
    'Initializing lair keystore...': 'Création de vos clés…',
    'Starting lair keystore...': 'Déverrouillage…',
    'Starting Holochain...': 'Ouverture de votre boutique…',
    'Bringing your shop back...': 'Votre boutique revient. Cela peut prendre quelques minutes…',
    'Licensed under the Cryptographic Autonomy License v1.0': 'Cryptographic Autonomy License v1.0',
    '~hint': 'La première fois, cela peut prendre une minute ou deux.',
    '~version': 'version',
  };
  const lang = (navigator.language || 'en').slice(0, 2);
  const T = { tr: TR, fr: FR }[lang] || EN;
  document.documentElement.lang = T === EN ? 'en' : lang;

  const app = document.getElementById('app');
  const el = (tag, cls, text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text });
  const mark = el('div', 'pc-mark');
  mark.append(el('i', ''), el('i', ''));
  app.prepend(mark);
  const name = el('div', 'pc-name', 'peer');
  name.append(el('span', '', 'craft'), ' ', el('i', '', 'Beta'));
  document.getElementById('productName').before(name);
  const activity = document.getElementById('activity');
  const hint = el('div', 'pc-hint', T['~hint']);
  activity.after(hint);
  for (const i of document.querySelectorAll('input[placeholder]')) i.placeholder = T[i.placeholder] || i.placeholder;

  // Kangaroo writes its texts in English, some of them later; swap each one we know.
  const words = () => {
    const walk = document.createTreeWalker(app, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const s = n.data.replace(/\s+/g, ' ').trim();
      let to = T[s];
      if (s.startsWith('Choose whether you want to set up')) to = T['~choose'];
      else if (/^version \d/.test(s) && T['~version'] !== 'version') to = s.replace('version', T['~version']);
      if (to && to !== s) n.data = n.data.match(/^\s*/)[0] + to + n.data.match(/\s*$/)[0];
    }
    const busy = !activity.classList.contains('hidden');
    document.body.classList.toggle('pc-busy', busy);
    hint.classList.toggle('hidden', !busy);
  };
  words();
  new MutationObserver(words).observe(app, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class'] });
})();
