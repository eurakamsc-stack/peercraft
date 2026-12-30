<script lang="ts">
  import { SITE as SITE_URL } from "../lib/site";
  // Browser version only: Settings > Browser shop. Says where the key is, how to take the shop
  // to the desktop app (backup above + restore in the app = shop move), sign out, close.
  import { lang } from "../lib/i18n";
  import { signOut, closeBrowserShop, whoAmI, type Me } from "../lib/webseller";

  const T = {
    en: {
      title: "Browser shop", who: "Signed in as",
      key: "Your shop's key is kept on PeerCraft's server while your shop is in the browser. When Holochain's browser tools are ready, we will give it back to you.",
      moveT: "Take your shop to the desktop app", m1: "Download a backup of your shop (Back up and restore, above).", m2: "Install the PeerCraft app on your computer and open it.",
      m3: "In the app, choose Restore and pick the backup file. Your shop, listings and shop link move to the app, where the key is yours.", m4: "Finish your open orders first, then close the browser shop below.",
      app: "Download the app", out: "Sign out",
      closeT: "Close browser shop", closeHelp: "This deletes your browser shop's key and settings from our server. Make a backup first. It cannot be undone.",
      sure: "Type CLOSE to confirm", closeBtn: "Close my browser shop", closed: "Your browser shop is closed.", fail: "It did not work. Please try again.",
    },
    tr: {
      title: "Tarayıcı dükkânı", who: "Giriş yapan:",
      key: "Dükkânın tarayıcıdayken anahtarı PeerCraft'ın sunucusunda saklanır. Holochain'in tarayıcı araçları hazır olunca anahtarı sana geri veririz.",
      moveT: "Dükkânını masaüstü uygulamaya taşı", m1: "Dükkânının yedeğini indir (yukarıdaki Yedekle ve geri yükle).", m2: "PeerCraft uygulamasını bilgisayarına kur ve aç.",
      m3: "Uygulamada Geri yükle'yi seç ve yedek dosyasını göster. Dükkânın, ilanların ve dükkân bağlantın uygulamaya geçer; anahtar artık senin elinde.", m4: "Önce açık siparişlerini bitir, sonra aşağıdan tarayıcı dükkânını kapat.",
      app: "Uygulamayı indir", out: "Çıkış yap",
      closeT: "Tarayıcı dükkânını kapat", closeHelp: "Bu, tarayıcı dükkânının anahtarını ve ayarlarını sunucumuzdan siler. Önce yedek al. Geri alınamaz.",
      sure: "Onaylamak için CLOSE yaz", closeBtn: "Tarayıcı dükkânımı kapat", closed: "Tarayıcı dükkânın kapandı.", fail: "Olmadı. Lütfen tekrar dene.",
    },
  };
  const tx = $derived(T[$lang] ?? T.en);
  let me = $state<Me | null>(null), word = $state(""), busy = $state(false), msg = $state("");
  $effect(() => { whoAmI().then(m => (me = m)).catch(() => {}); });
  async function close() {
    busy = true; msg = "";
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
