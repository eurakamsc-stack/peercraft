<script lang="ts">
  import { SITE as SITE_URL } from "../lib/site";
  // Browser version only: Settings > Browser shop. Says where the key is, how to take the shop
  // to the desktop app (backup above + restore in the app = shop move), sign out, close.
  import { lang } from "../lib/i18n";
  import type { Api } from "../lib/api";
  import { closeShop } from "../lib/away";
  import { myShop } from "../lib/backup";
  import { signOut, closeBrowserShop, whoAmI, post, type Me } from "../lib/webseller";

  // "account": e-mail and sign-out (Options, first tab). "move": take the shop to the app, close it.
  let { api, part = "all" }: { api: Api | null; part?: "all" | "account" | "move" } = $props();
  const T = {
    en: {
      chg: "Change e-mail", newMail: "New e-mail address", chgHelp: "We send one code to your old address and one to the new one, so nobody else can take your shop.", sendC: "Send the codes", cOld: "Code from your old address", cNew: "Code from your new address", save: "Save new e-mail", cancel: "Cancel", moved: "Your e-mail is changed. Use the new address the next time you sign in.", test: "Test version: your codes are", noOld: "Can't open your old address? Download a backup now (Backup tab) while you are still signed in. You can restore your shop from it in a new account or in the app.", eEmail: "Please check the new e-mail address.", eCode: "One of the codes is not right or has expired.", eWait: "Too many tries. Please wait a little and try again.", eMail: "We could not send the e-mail. Please try again.", eUsed: "This address already has a browser shop.",
      title: "Browser shop", who: "Signed in as",
      key: "Your shop's key is kept on PeerCraft's server while your shop is in the browser. When Holochain's browser tools are ready, we will give it back to you.",
      moveT: "Take your shop to the desktop app", m1: "Finish your open orders first, then download a full backup of your shop (Backup tab).", m2: "Install the PeerCraft app on your computer and open it.",
      m3: "On the app's first screen, open \"I already have a shop\", choose Restore from backup and pick the file. Your shop, listings and shop link move to the app, where the key is yours.", m4: "Check your shop in the app, then close the browser shop below. Your listing links, card payments and order e-mails then follow by themselves.",
      app: "Download the app", out: "Sign out",
      closeT: "Close browser shop", closeHelp: "This takes your shop off PeerCraft and deletes your sign-in and settings from our server; its key is never used again. Make a backup first. It cannot be undone.",
      sure: "Type CLOSE to confirm", closeBtn: "Close my browser shop", closed: "Your browser shop is closed.", fail: "It did not work. Please try again.",
    },
    fr: {
      chg: "Changer de courriel", newMail: "Nouvelle adresse courriel", chgHelp: "Nous envoyons un code à votre ancienne adresse et un autre à la nouvelle, pour que personne d'autre ne puisse prendre votre boutique.", sendC: "Envoyer les codes", cOld: "Code reçu à l'ancienne adresse", cNew: "Code reçu à la nouvelle adresse", save: "Enregistrer la nouvelle adresse", cancel: "Annuler", moved: "Votre adresse est changée. Utilisez la nouvelle à votre prochaine connexion.", test: "Version de test : vos codes sont", noOld: "Vous n'avez plus accès à l'ancienne adresse ? Téléchargez une sauvegarde maintenant (onglet Sauvegarde), pendant que vous êtes encore connecté. Vous pourrez restaurer votre boutique dans un nouveau compte ou dans l'application.", eEmail: "Veuillez vérifier la nouvelle adresse courriel.", eCode: "Un des codes n'est pas bon ou a expiré.", eWait: "Trop d'essais. Patientez un peu et réessayez.", eMail: "Nous n'avons pas pu envoyer le courriel. Veuillez réessayer.", eUsed: "Cette adresse a déjà une boutique dans le navigateur.",
      title: "Boutique dans le navigateur", who: "Connecté en tant que",
      key: "La clé de votre boutique est gardée sur le serveur de PeerCraft tant que votre boutique est dans le navigateur. Quand les outils de navigateur de Holochain seront prêts, nous vous la rendrons.",
      moveT: "Déplacer votre boutique vers l'application de bureau", m1: "Terminez d'abord vos commandes ouvertes, puis téléchargez une sauvegarde complète de votre boutique (onglet Sauvegarde).", m2: "Installez l'application PeerCraft sur votre ordinateur et ouvrez-la.",
      m3: "Sur le premier écran de l'application, ouvrez « J'ai déjà une boutique », choisissez Restaurer une sauvegarde et sélectionnez le fichier. Votre boutique, vos fiches et le lien de votre boutique passent dans l'application, où la clé est à vous.", m4: "Vérifiez votre boutique dans l'application, puis fermez la boutique dans le navigateur ci-dessous. Vos liens, vos paiements par carte et vos courriels de commande suivent alors tout seuls.",
      app: "Télécharger l'application", out: "Se déconnecter",
      closeT: "Fermer la boutique dans le navigateur", closeHelp: "Cela retire votre boutique de PeerCraft et supprime votre connexion et vos réglages de notre serveur ; sa clé n'est plus jamais utilisée. Faites d'abord une sauvegarde. C'est irréversible.",
      sure: "Saisissez CLOSE pour confirmer", closeBtn: "Fermer ma boutique dans le navigateur", closed: "Votre boutique dans le navigateur est fermée.", fail: "Ça n'a pas fonctionné. Veuillez réessayer.",
    },
    tr: {
      chg: "E-postayı değiştir", newMail: "Yeni e-posta adresi", chgHelp: "Dükkânını başkası alamasın diye eski adresine bir kod, yeni adresine bir kod göndeririz.", sendC: "Kodları gönder", cOld: "Eski adresine gelen kod", cNew: "Yeni adresine gelen kod", save: "Yeni e-postayı kaydet", cancel: "Vazgeç", moved: "E-posta adresin değişti. Bir dahaki girişte yeni adresini kullan.", test: "Deneme sürümü: kodların", noOld: "Eski adresini açamıyor musun? Hâlâ giriş yapmışken şimdi yedek indir (Yedekleme sekmesi). Dükkânını bu yedekle yeni bir hesapta ya da uygulamada geri yükleyebilirsin.", eEmail: "Lütfen yeni e-posta adresini kontrol et.", eCode: "Kodlardan biri yanlış ya da süresi dolmuş.", eWait: "Çok fazla deneme. Biraz bekleyip tekrar dene.", eMail: "E-postayı gönderemedik. Lütfen tekrar dene.", eUsed: "Bu adresin zaten bir tarayıcı dükkânı var.",
      title: "Tarayıcı dükkânı", who: "Giriş yapan:",
      key: "Dükkânın tarayıcıdayken anahtarı PeerCraft'ın sunucusunda saklanır. Holochain'in tarayıcı araçları hazır olunca anahtarı sana geri veririz.",
      moveT: "Dükkânını masaüstü uygulamaya taşı", m1: "Önce açık siparişlerini bitir, sonra dükkânının tam yedeğini indir (Yedekleme sekmesi).", m2: "PeerCraft uygulamasını bilgisayarına kur ve aç.",
      m3: "Uygulamanın ilk ekranında \"Zaten bir dükkânım var\" satırını aç, yedekten geri yüklemeyi seç ve dosyayı göster. Dükkânın, ilanların ve dükkân bağlantın uygulamaya geçer; anahtar artık senin elinde.", m4: "Uygulamadaki dükkânını kontrol et, sonra aşağıdan tarayıcı dükkânını kapat. İlan bağlantıların, kart ödemen ve sipariş e-postaların kendiliğinden yeni dükkâna geçer.",
      app: "Uygulamayı indir", out: "Çıkış yap",
      closeT: "Tarayıcı dükkânını kapat", closeHelp: "Bu, dükkânını PeerCraft'tan kaldırır ve giriş bilgini ile ayarlarını sunucumuzdan siler; anahtarı bir daha asla kullanılmaz. Önce yedek al. Geri alınamaz.",
      sure: "Onaylamak için CLOSE yaz", closeBtn: "Tarayıcı dükkânımı kapat", closed: "Tarayıcı dükkânın kapandı.", fail: "Olmadı. Lütfen tekrar dene.",
    },
  };
  const tx = $derived(T[$lang] ?? T.en);
  let me = $state<Me | null>(null), word = $state(""), busy = $state(false), msg = $state("");
  $effect(() => { whoAmI().then(m => (me = m)).catch(() => {}); });
  // Change of e-mail (server.mjs "POST email"): a code to the old address and one to the new.
  let chg = $state<"" | "ask" | "codes" | "done">(""), mail = $state(""), cOld = $state(""), cNew = $state(""), shown = $state(""), mErr = $state("");
  const why = (e?: string) => ({ email: tx.eEmail, code: tx.eCode, wait: tx.eWait, mail: tx.eMail, used: tx.eUsed })[e ?? ""] ?? tx.fail;
  const reset = () => { chg = ""; mail = cOld = cNew = shown = mErr = ""; };
  async function sendCodes(ev: Event) {
    ev.preventDefault(); mErr = ""; busy = true;
    const r = await post("email", { email: mail, lang: $lang }).catch(() => null);
    busy = false;
    if (!r?.ok) { mErr = why(r?.error); return; }
    shown = r.old ? `${r.old} / ${r.new}` : ""; cOld = cNew = ""; chg = "codes";
  }
  async function saveMail(ev: Event) {
    ev.preventDefault(); mErr = ""; busy = true;
    const r = await post("emailok", { old: cOld, new: cNew }).catch(() => null);
    busy = false;
    if (!r?.ok) { mErr = why(r?.error); return; }
    me = await whoAmI().catch(() => me); reset(); chg = "done";
  }
  async function close() {
    busy = true; msg = "";
    // First take the shop off the website and out of other people's apps (away.ts): once its key is
    // gone nobody could answer an order any more, and nobody could take the shop down either.
    const shop = api ? await myShop(api).catch(() => undefined) : undefined;
    if (shop === undefined || (shop && !(await closeShop(api!)))) { busy = false; msg = tx.fail; return; }
    const r = await closeBrowserShop().catch(() => ({ ok: false }));
    busy = false;
    if (!r.ok) { msg = tx.fail; return; }
    msg = tx.closed;
    setTimeout(() => (location.href = import.meta.env.BASE_URL), 1500);
  }
</script>

<div class="panel">
  <h2>{tx.title}</h2>
  {#if me}<p class="small">{tx.who} <b>{me.email}</b></p>{/if}
  {#if me?.canMoveEmail && part !== "move"}
    {#if chg === "ask"}
      <form class="chg" onsubmit={sendCodes}>
        <p class="muted small">{tx.chgHelp}</p>
        <label class="small">{tx.newMail}<input type="email" required maxlength="200" bind:value={mail} /></label>
        <div class="row"><button class="btn" disabled={busy}>{tx.sendC}</button><button type="button" class="ghost" disabled={busy} onclick={reset}>{tx.cancel}</button></div>
        <p class="muted small">{tx.noOld}</p>
      </form>
    {:else if chg === "codes"}
      <form class="chg" onsubmit={saveMail}>
        {#if shown}<p class="small">{tx.test} <b>{shown}</b></p>{/if}
        <label class="small">{tx.cOld} ({me.email})<input inputmode="numeric" autocomplete="off" maxlength="6" required bind:value={cOld} /></label>
        <label class="small">{tx.cNew} ({mail})<input inputmode="numeric" autocomplete="off" maxlength="6" required bind:value={cNew} /></label>
        <div class="row"><button class="btn" disabled={busy}>{tx.save}</button><button type="button" class="ghost" disabled={busy} onclick={reset}>{tx.cancel}</button></div>
      </form>
    {:else}
      {#if chg === "done"}<p class="small">{tx.moved}</p>{/if}
      <div class="row"><button class="ghost" onclick={() => { reset(); chg = "ask"; }}>{tx.chg}</button></div>
    {/if}
    {#if mErr}<p class="small">{mErr}</p>{/if}
  {/if}
  {#if part !== "move"}<div class="row"><button class="ghost" onclick={signOut}>{tx.out}</button></div>{/if}
  {#if part !== "account"}
  <p class="muted">{tx.key}</p>
  <h3>{tx.moveT}</h3>
  <ol class="small"><li>{tx.m1}</li><li>{tx.m2}</li><li>{tx.m3}</li><li>{tx.m4}</li></ol>
  <div class="row">
    <a class="btn" href={SITE_URL + "/download"} target="_blank" rel="noopener">{tx.app}</a>
  </div>
  <h3>{tx.closeT}</h3>
  <p class="muted small">{tx.closeHelp}</p>
  <div class="row">
    <input class="word" bind:value={word} placeholder={tx.sure} aria-label={tx.sure} />
    <button class="btn danger" disabled={busy || word.trim() !== "CLOSE"} onclick={close}>{tx.closeBtn}</button>
  </div>
  {#if msg}<p class="small">{msg}</p>{/if}
  {/if}
</div>

<style>
  .panel { display: grid; gap: 12px; margin-bottom: 28px; }
  h3 { font-size: 16px; margin: 10px 0 0; }
  ol { margin: 0; padding-left: 20px; display: grid; gap: 6px; }
  .row { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; }
  .chg { display: grid; gap: 12px; max-width: 460px; }
  .chg label { display: grid; gap: 6px; overflow-wrap: anywhere; }
  .word { max-width: 240px; }
  .small { font-size: 14px; margin: 0; }
  .muted { color: var(--soft); margin: 0; }
</style>
