<script lang="ts">
  import { SITE as SITE_URL } from "../lib/site";
  // Top of the Shop Manager home: tells the seller a newer PeerCraft is out and how to get it
  // on their computer. Shows nothing when the app is current or the check can't be made.
  import { onMount } from "svelte";
  import { lang } from "../lib/i18n";
  import { checkUpdate, myOs, type Update } from "../lib/update";

  const current = __APP_VERSION__;
  const os = myOs();
  let up = $state<Update | null>(null);
  let open = $state(false);
  let hidden = $state("");
  const KEY = "peercraft.updateLater";

  onMount(() => {
    hidden = localStorage.getItem(KEY) || "";
    if (import.meta.env.VITE_TARGET === "web") return; // the browser version is always the newest
    const look = () => checkUpdate(current).then(u => (up = u)).catch(() => {});
    look();
    const id = setInterval(look, 6 * 3600_000);
    return () => clearInterval(id);
  });

  const TX = {
    en: {
      title: "A new PeerCraft is out: {v}", yours: "You have {c}.",
      bigWhy: "This is a big update. Buyers and the website are already on the new version, so please update today.",
      smallWhy: "It fixes problems and adds new things.",
      how: "How to update", download: "Download {v}", later: "Later",
      small: {
        win: ["Close PeerCraft completely and open it again.", "A window asks \"Install and Restart\": press it. PeerCraft opens again on the new version.", "If no window comes, press Download, open the downloaded file and follow it."],
        linux: ["Close PeerCraft completely and open it again.", "A window asks \"Install and Restart\": press it.", "If no window comes, press Download and use the new file instead of the old one."],
        mac: ["Press Download. A Mac cannot update PeerCraft by itself.", "Close PeerCraft (PeerCraft menu, Quit).", "Open the downloaded file, drag PeerCraft into Applications and choose Replace."],
      },
      big: {
        win: ["Press Download.", "Close PeerCraft completely.", "Open the downloaded file. Do not remove the old PeerCraft first: your shop and listings move to the new version by themselves."],
        linux: ["Press Download.", "Close PeerCraft completely.", "Make the new file runnable and open it. Keep the old file until your shop shows in the new one."],
        mac: ["Press Download.", "Close PeerCraft (PeerCraft menu, Quit).", "Open the downloaded file, drag PeerCraft into Applications and choose Replace. Your shop and listings move to the new version by themselves."],
      },
    },
    fr: {
      title: "Un nouveau PeerCraft est sorti : {v}", yours: "Vous avez {c}.",
      bigWhy: "C'est une grande mise à jour. Les acheteurs et le site web sont déjà sur la nouvelle version : veuillez mettre à jour aujourd'hui.",
      smallWhy: "Elle corrige des problèmes et ajoute des nouveautés.",
      how: "Comment mettre à jour", download: "Télécharger {v}", later: "Plus tard",
      small: {
        win: ["Fermez complètement PeerCraft et rouvrez-le.", "Une fenêtre propose « Install and Restart » : appuyez dessus. PeerCraft se rouvre sur la nouvelle version.", "Si aucune fenêtre n'apparaît, appuyez sur Télécharger, ouvrez le fichier téléchargé et suivez les étapes."],
        linux: ["Fermez complètement PeerCraft et rouvrez-le.", "Une fenêtre propose « Install and Restart » : appuyez dessus.", "Si aucune fenêtre n'apparaît, appuyez sur Télécharger et utilisez le nouveau fichier à la place de l'ancien."],
        mac: ["Appuyez sur Télécharger. Un Mac ne peut pas mettre PeerCraft à jour tout seul.", "Fermez PeerCraft (menu PeerCraft, Quitter).", "Ouvrez le fichier téléchargé, faites glisser PeerCraft dans Applications et choisissez Remplacer."],
      },
      big: {
        win: ["Appuyez sur Télécharger.", "Fermez complètement PeerCraft.", "Ouvrez le fichier téléchargé. Ne désinstallez pas l'ancien PeerCraft d'abord : votre boutique et vos fiches passent toutes seules dans la nouvelle version."],
        linux: ["Appuyez sur Télécharger.", "Fermez complètement PeerCraft.", "Rendez le nouveau fichier exécutable et ouvrez-le. Gardez l'ancien fichier jusqu'à ce que votre boutique apparaisse dans le nouveau."],
        mac: ["Appuyez sur Télécharger.", "Fermez PeerCraft (menu PeerCraft, Quitter).", "Ouvrez le fichier téléchargé, faites glisser PeerCraft dans Applications et choisissez Remplacer. Votre boutique et vos fiches passent toutes seules dans la nouvelle version."],
      },
    },
    tr: {
      title: "PeerCraft'ın yeni sürümü çıktı: {v}", yours: "Sende {c} var.",
      bigWhy: "Bu büyük bir güncelleme. Alıcılar ve site yeni sürümde, lütfen bugün güncelle.",
      smallWhy: "Hataları düzeltir ve yeni şeyler ekler.",
      how: "Nasıl güncellerim?", download: "{v} indir", later: "Sonra",
      small: {
        win: ["PeerCraft'ı tamamen kapat ve yeniden aç.", "\"Install and Restart\" diye soran bir pencere çıkar: ona bas. PeerCraft yeni sürümle açılır.", "Pencere çıkmazsa İndir'e bas, inen dosyayı aç ve adımları izle."],
        linux: ["PeerCraft'ı tamamen kapat ve yeniden aç.", "\"Install and Restart\" diye soran pencere çıkar: ona bas.", "Pencere çıkmazsa İndir'e bas ve eski dosya yerine yenisini kullan."],
        mac: ["İndir'e bas. Mac PeerCraft'ı kendi kendine güncelleyemiyor.", "PeerCraft'ı kapat (PeerCraft menüsü, Çıkış).", "İnen dosyayı aç, PeerCraft'ı Uygulamalar klasörüne sürükle ve Değiştir'i seç."],
      },
      big: {
        win: ["İndir'e bas.", "PeerCraft'ı tamamen kapat.", "İnen dosyayı aç. Eski PeerCraft'ı önce silme: dükkânın ve ürünlerin yeni sürüme kendiliğinden taşınır."],
        linux: ["İndir'e bas.", "PeerCraft'ı tamamen kapat.", "Yeni dosyayı çalıştırılabilir yap ve aç. Dükkânın yenisinde görünene kadar eski dosyayı silme."],
        mac: ["İndir'e bas.", "PeerCraft'ı kapat (PeerCraft menüsü, Çıkış).", "İnen dosyayı aç, PeerCraft'ı Uygulamalar klasörüne sürükle ve Değiştir'i seç. Dükkânın ve ürünlerin yeni sürüme kendiliğinden taşınır."],
      },
    },
  };
  const tx = $derived(TX[$lang] ?? TX.en);
  const fill = (s: string) => s.replace("{v}", up?.latest ?? "").replace("{c}", current);
  const steps = $derived(up ? tx[up.big ? "big" : "small"][os] : []);
  function later() { if (up) { localStorage.setItem(KEY, up.latest); hidden = up.latest; } }
</script>

{#if up && (up.big || hidden !== up.latest)}
  <section class="upd" class:big={up.big} role="status">
    <div class="top">
      <div>
        <b>{fill(tx.title)}</b>
        <span>{fill(tx.yours)} {up.big ? tx.bigWhy : tx.smallWhy}</span>
      </div>
      <div class="acts">
        {#if !open}<button class="btn" onclick={() => (open = true)}>{tx.how}</button>{/if}
        <a class="btn ghost" href={SITE_URL + "/download?os=" + os} target="_blank" rel="noreferrer">{fill(tx.download)}</a>
        {#if !up.big}<button class="link" onclick={later}>{tx.later}</button>{/if}
      </div>
    </div>
    {#if open}
      <ol>{#each steps as s}<li>{s}</li>{/each}</ol>
    {/if}
  </section>
{/if}

<style>
  .upd { border: 1px solid var(--line); border-left: 6px solid var(--blue); background: var(--card); border-radius: 12px; padding: 18px 22px; margin-bottom: 28px; }
  .upd.big { border-left-color: var(--brand); background: var(--warnbg); }
  .top { display: flex; justify-content: space-between; align-items: center; gap: 16px; flex-wrap: wrap; }
  .top b { display: block; font-size: 18px; font-weight: 600; margin-bottom: 4px; }
  .top span { color: var(--soft); }
  .acts { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .ghost { background: transparent; color: var(--ink); border: 1px solid var(--ink); text-decoration: none; }
  .link { all: unset; cursor: pointer; color: var(--soft); text-decoration: underline; padding: 4px; }
  .link:focus-visible { outline: 3px solid var(--blue); }
  ol { margin: 14px 0 0; padding-left: 22px; display: grid; gap: 6px; }
</style>
