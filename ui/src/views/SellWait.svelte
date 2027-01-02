<script lang="ts">
  // Browser version only: the shop server did not give the seller's settings (main.ts).
  import { lang } from "../lib/i18n";
  const T = {
    en: { t: "Your shop can't be opened right now", p: "The shop server is not answering. Your shop and your settings are safe. Please try again in a minute.", b: "Try again" },
    fr: { t: "Votre boutique ne peut pas s'ouvrir pour le moment", p: "Le serveur ne répond pas. Votre boutique et vos réglages sont en sécurité. Réessayez dans une minute.", b: "Réessayer" },
    tr: { t: "Dükkânın şu an açılamıyor", p: "Dükkân sunucusu yanıt vermiyor. Dükkânın ve ayarların güvende. Bir dakika sonra tekrar dene.", b: "Tekrar dene" },
  };
  const tx = $derived(T[$lang] ?? T.en);
</script>

<main><h1>{tx.t}</h1><p>{tx.p}</p><button class="btn" onclick={() => location.reload()}>{tx.b}</button></main>

<style>
  main { max-width: 460px; margin: 18vh auto 0; padding: 0 20px; display: grid; gap: 14px; justify-items: start; }
  h1 { font-size: 24px; margin: 0; }
  p { margin: 0; color: var(--soft); }
</style>
