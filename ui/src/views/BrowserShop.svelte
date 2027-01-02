<script lang="ts">
  import { SITE as SITE_URL } from "../lib/site";
  // Browser version only: Settings > Browser shop. Says where the key is, how to take the shop
  // to the desktop app (backup above + restore in the app = shop move), sign out, close.
  import { lang } from "../lib/i18n";
  import type { Api } from "../lib/api";
  import { closeShop } from "../lib/away";
  import { myShop } from "../lib/backup";
  import { signOut, closeBrowserShop, whoAmI, type Me } from "../lib/webseller";

  let { api }: { api: Api | null } = $props();
  const T = {
    en: {
      title: "Browser shop", who: "Signed in as",
      key: "Your shop's key is kept on PeerCraft's server while your shop is in the browser. When Holochain's browser tools are ready, we will give it back to you.",
      moveT: "Take your shop to the desktop app", m1: "Download a backup of your shop (Backup tab).", m2: "Install the PeerCraft app on your computer and open it.",
      m3: "In the app, choose Restore and pick the backup file. Your shop, listings and shop link move to the app, where the key is yours.", m4: "Finish your open orders first, then close the browser shop below.",
      app: "Download the app", out: "Sign out",
      closeT: "Close browser shop", closeHelp: "This takes your shop off PeerCraft and deletes your sign-in and settings from our server; its key is never used again. Make a backup first. It cannot be undone.",
      sure: "Type CLOSE to confirm", closeBtn: "Close my browser shop", closed: "Your browser shop is closed.", fail: "It did not work. Please try again.",
    },
    fr: {
      title: "Boutique dans le navigateur", who: "Connecté en tant que",
      key: "La clé de votre boutique est gardée sur le serveur de PeerCraft tant que votre boutique est dans le navigateur. Quand les outils de navigateur de Holochain seront prêts, nous vous la rendrons.",
      moveT: "Déplacer votre boutique vers l'application de bureau", m1: "Téléchargez une sauvegarde de votre boutique (onglet Sauvegarde).", m2: "Installez l'application PeerCraft sur votre ordinateur et ouvrez-la.",
      m3: "Dans l'application, choisissez Restaurer et sélectionnez le fichier de sauvegarde. Votre boutique, vos fiches et le lien de votre boutique passent dans l'application, où la clé est à vous.", m4: "Terminez d'abord vos commandes ouvertes, puis fermez la boutique dans le navigateur ci-dessous.",
      app: "Télécharger l'application", out: "Se déconnecter",
      closeT: "Fermer la boutique dans le navigateur", closeHelp: "Cela retire votre boutique de PeerCraft et supprime votre connexion et vos réglages de notre serveur ; sa clé n'est plus jamais utilisée. Faites d'abord une sauvegarde. C'est irréversible.",
      sure: "Saisissez CLOSE pour confirmer", closeBtn: "Fermer ma boutique dans le navigateur", closed: "Votre boutique dans le navigateur est fermée.", fail: "Ça n'a pas fonctionné. Veuillez réessayer.",
    },
    tr: {
      title: "Tarayıcı dükkânı", who: "Giriş yapan:",
      key: "Dükkânın tarayıcıdayken anahtarı PeerCraft'ın sunucusunda saklanır. Holochain'in tarayıcı araçları hazır olunca anahtarı sana geri veririz.",
      moveT: "Dükkânını masaüstü uygulamaya taşı", m1: "Dükkânının yedeğini indir (Yedekleme sekmesi).", m2: "PeerCraft uygulamasını bilgisayarına kur ve aç.",
      m3: "Uygulamada Geri yükle'yi seç ve yedek dosyasını göster. Dükkânın, ilanların ve dükkân bağlantın uygulamaya geçer; anahtar artık senin elinde.", m4: "Önce açık siparişlerini bitir, sonra aşağıdan tarayıcı dükkânını kapat.",
      app: "Uygulamayı indir", out: "Çıkış yap",
      closeT: "Tarayıcı dükkânını kapat", closeHelp: "Bu, dükkânını PeerCraft'tan kaldırır ve giriş bilgini ile ayarlarını sunucumuzdan siler; anahtarı bir daha asla kullanılmaz. Önce yedek al. Geri alınamaz.",
      sure: "Onaylamak için CLOSE yaz", closeBtn: "Tarayıcı dükkânımı kapat", closed: "Tarayıcı dükkânın kapandı.", fail: "Olmadı. Lütfen tekrar dene.",
    },
  };
  const tx = $derived(T[$lang] ?? T.en);
  let me = $state<Me | null>(null), word = $state(""), busy = $state(false), msg = $state("");
  $effect(() => { whoAmI().then(m => (me = m)).catch(() => {}); });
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
  <p class="muted">{tx.key}</p>
  <h3>{tx.moveT}</h3>
  <ol class="small"><li>{tx.m1}</li><li>{tx.m2}</li><li>{tx.m3}</li><li>{tx.m4}</li></ol>
  <div class="row">
    <a class="btn" href={SITE_URL + "/download"} target="_blank" rel="noopener">{tx.app}</a>
    <button class="ghost" onclick={signOut}>{tx.out}</button>
  </div>
  <h3>{tx.closeT}</h3>
  <p class="muted small">{tx.closeHelp}</p>
  <div class="row">
    <input class="word" bind:value={word} placeholder={tx.sure} aria-label={tx.sure} />
    <button class="btn danger" disabled={busy || word.trim() !== "CLOSE"} onclick={close}>{tx.closeBtn}</button>
  </div>
  {#if msg}<p class="small">{msg}</p>{/if}
</div>

<style>
  .panel { display: grid; gap: 12px; margin-bottom: 28px; }
  h3 { font-size: 16px; margin: 10px 0 0; }
  ol { margin: 0; padding-left: 20px; display: grid; gap: 6px; }
  .row { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; }
  .word { max-width: 240px; }
  .small { font-size: 14px; margin: 0; }
  .muted { color: var(--soft); margin: 0; }
</style>
