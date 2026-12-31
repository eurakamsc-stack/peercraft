<script lang="ts">
  // Shown over the whole window until Holochain answers the first call. After an update the
  // first start can take minutes (the keystore and the engine get ready again); without this
  // the window looked empty or black and people thought PeerCraft had broken.
  import { onMount } from "svelte";
  import { lang } from "../lib/i18n";

  let { failed = "" }: { failed?: string } = $props();
  const T = {
    en: { title: "Opening, please wait", p: "PeerCraft is getting your shop ready.", long: "After an update the first start can take a few minutes. Please don't close PeerCraft.", stuck: "Still waiting? Close PeerCraft and open it again. Your shop and orders stay safe.", err: "PeerCraft could not start. Close it and open it again." },
    fr: { title: "Ouverture, veuillez patienter", p: "PeerCraft prépare votre boutique.", long: "Après une mise à jour, le premier démarrage peut prendre quelques minutes. Veuillez ne pas fermer PeerCraft.", stuck: "Toujours en attente ? Fermez PeerCraft et rouvrez-le. Votre boutique et vos commandes restent en sécurité.", err: "PeerCraft n'a pas pu démarrer. Fermez-le et rouvrez-le." },
    tr: { title: "Açılıyor, lütfen bekleyin", p: "PeerCraft dükkânını hazırlıyor.", long: "Güncellemeden sonra ilk açılış birkaç dakika sürebilir. Lütfen PeerCraft'ı kapatma.", stuck: "Hâlâ bekliyor mu? PeerCraft'ı kapatıp yeniden aç. Dükkânın ve siparişlerin güvende kalır.", err: "PeerCraft açılamadı. Kapatıp yeniden aç." },
  };
  let w = $derived(T[$lang] ?? T.en);
  let secs = $state(0);
  onMount(() => { const id = setInterval(() => secs++, 1000); return () => clearInterval(id); });
</script>

<div class="opening" role="status" aria-live="polite">
  <div class="box">
    <div class="mark" aria-hidden="true"><i></i><i></i></div>
    {#if failed}
      <h1>{w.err}</h1>
      <p class="small">{failed}</p>
    {:else}
      <h1>{w.title}</h1>
      <div class="bar" aria-hidden="true"><span></span></div>
      <p>{w.p}</p>
      {#if secs >= 15}<p class="small">{w.long}</p>{/if}
      {#if secs >= 300}<p class="small">{w.stuck}</p>{/if}
    {/if}
  </div>
</div>

<style>
  .opening { position: fixed; inset: 0; z-index: 1000; display: grid; place-items: center; background: #111111; color: #f4f2ee; padding: 24px; }
  .box { max-width: 460px; text-align: center; }
  .mark { display: flex; justify-content: center; gap: 6px; margin-bottom: 22px; }
  .mark i { width: 18px; height: 18px; border-radius: 50%; background: #f4f2ee; animation: pulse 1.4s ease-in-out infinite; }
  .mark i + i { background: #ff5b1f; animation-delay: .7s; }
  h1 { font-size: 26px; font-weight: 700; margin: 0 0 18px; }
  p { margin: 10px 0 0; font-size: 17px; line-height: 1.45; color: #d9d6d0; }
  .small { font-size: 15px; color: #aaa69f; }
  .bar { height: 4px; border-radius: 4px; background: #2c2c2c; overflow: hidden; margin: 0 auto 6px; width: 220px; }
  .bar span { display: block; height: 100%; width: 40%; border-radius: 4px; background: #ff5b1f; animation: slide 1.6s ease-in-out infinite; }
  @keyframes slide { from { transform: translateX(-100%); } to { transform: translateX(250%); } }
  @keyframes pulse { 50% { opacity: .35; } }
  @media (prefers-reduced-motion: reduce) { .mark i, .bar span { animation: none; } }
</style>
