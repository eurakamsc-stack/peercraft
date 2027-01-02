<script lang="ts">
  import brandLogo from "../../../web/public/brand/peercraft-logo.svg";
  import { SITE as SITE_URL } from "../lib/site";
  // Browser version only (peer-craft.com/sell/): sign in with an e-mail code. A first-time
  // seller must tick the agreement, which says plainly that PeerCraft keeps their shop's key
  // on its server until they move the shop to the app (or to Holo, once that is ready).
  import { lang } from "../lib/i18n";
  import { post } from "../lib/webseller";

  const T = {
    en: {
      title: "Open your shop in the browser", sub: "No download, nothing to install. Your shop is on the same PeerCraft network as the app.",
      email: "Your e-mail", send: "Send me a code", code: "The 6-digit code we sent you", go: "Sign in", back: "Use another e-mail",
      testCode: "Test version: your code is", sent: "We sent a code to",
      agreeTitle: "Before you start, please read this",
      a1: "In the browser, your shop's key is kept on PeerCraft's server. The key is what proves a shop is yours. In the desktop app it stays on your own computer.",
      a2: "Our server can technically read what your buyers send you, such as their address. We use it only to run your shop and never share or sell it.",
      a3: "You can take your shop to the desktop app at any time (Settings, Browser shop). When Holochain's browser tools are ready, we will give the key back to you.",
      agree: "I understand and want my shop in the browser", need: "Please tick the box first.",
      app: "Prefer to keep your key yourself?", appLink: "Download the desktop app",
      errEmail: "Please check the e-mail address.", errCode: "That code is not right or has expired.", errWait: "Too many tries. Please wait a little and try again.",
      errFull: "The browser shop is full right now. Please try again later or use the app.", errMail: "We could not send the e-mail. Please try again.", err: "Something went wrong. Please try again.",
      busy: "Opening your shop… the first time takes about half a minute.",
    },
    fr: {
      title: "Ouvrez votre boutique dans le navigateur", sub: "Rien à télécharger, rien à installer. Votre boutique est sur le même réseau PeerCraft que l'application.",
      email: "Votre courriel", send: "Envoyez-moi un code", code: "Le code à 6 chiffres que nous vous avons envoyé", go: "Se connecter", back: "Utiliser un autre courriel",
      testCode: "Version de test : votre code est", sent: "Nous avons envoyé un code à",
      agreeTitle: "Avant de commencer, lisez ceci",
      a1: "Dans le navigateur, la clé de votre boutique est gardée sur le serveur de PeerCraft. C'est la clé qui prouve qu'une boutique est la vôtre. Dans l'application de bureau, elle reste sur votre propre ordinateur.",
      a2: "Notre serveur peut techniquement lire ce que vos acheteurs vous envoient, comme leur adresse. Nous ne l'utilisons que pour faire fonctionner votre boutique, et nous ne la partageons ni ne la vendons jamais.",
      a3: "Vous pouvez déplacer votre boutique vers l'application de bureau à tout moment (Paramètres, Boutique dans le navigateur). Quand les outils de navigateur de Holochain seront prêts, nous vous rendrons la clé.",
      agree: "Je comprends et je veux ma boutique dans le navigateur", need: "Veuillez d'abord cocher la case.",
      app: "Vous préférez garder votre clé vous-même ?", appLink: "Télécharger l'application de bureau",
      errEmail: "Veuillez vérifier l'adresse courriel.", errCode: "Ce code n'est pas bon ou a expiré.", errWait: "Trop d'essais. Patientez un peu et réessayez.",
      errFull: "La boutique dans le navigateur est complète pour le moment. Réessayez plus tard ou utilisez l'application.", errMail: "Nous n'avons pas pu envoyer le courriel. Veuillez réessayer.", err: "Un problème est survenu. Veuillez réessayer.",
      busy: "Ouverture de votre boutique… la première fois prend environ une demi-minute.",
    },
    tr: {
      title: "Dükkânını tarayıcıda aç", sub: "İndirme yok, kurulum yok. Dükkânın uygulamayla aynı PeerCraft ağında.",
      email: "E-posta adresin", send: "Bana kod gönder", code: "Gönderdiğimiz 6 haneli kod", go: "Giriş yap", back: "Başka e-posta kullan",
      testCode: "Deneme sürümü: kodun", sent: "Kodu şu adrese gönderdik:",
      agreeTitle: "Başlamadan önce lütfen oku",
      a1: "Tarayıcıda dükkânının anahtarı PeerCraft'ın sunucusunda saklanır. Anahtar, dükkânın senin olduğunu kanıtlar. Masaüstü uygulamada anahtar kendi bilgisayarında durur.",
      a2: "Sunucumuz, alıcıların sana gönderdiği bilgileri (örneğin adres) teknik olarak okuyabilir. Bunları yalnızca dükkânını çalıştırmak için kullanırız, kimseyle paylaşmayız ve satmayız.",
      a3: "Dükkânını istediğin zaman masaüstü uygulamaya taşıyabilirsin (Ayarlar, Tarayıcı dükkânı). Holochain'in tarayıcı araçları hazır olunca anahtarı sana geri veririz.",
      agree: "Anladım, dükkânım tarayıcıda olsun", need: "Lütfen önce kutuyu işaretle.",
      app: "Anahtarını kendin mi tutmak istersin?", appLink: "Masaüstü uygulamayı indir",
      errEmail: "Lütfen e-posta adresini kontrol et.", errCode: "Kod yanlış ya da süresi dolmuş.", errWait: "Çok fazla deneme. Biraz bekleyip tekrar dene.",
      errFull: "Tarayıcı dükkânı şu an dolu. Sonra tekrar dene ya da uygulamayı kullan.", errMail: "E-postayı gönderemedik. Lütfen tekrar dene.", err: "Bir şey ters gitti. Lütfen tekrar dene.",
      busy: "Dükkânın açılıyor… ilk seferde yarım dakika kadar sürer.",
    },
  };
  const tx = $derived(T[$lang] ?? T.en);

  let step = $state<"email" | "code">("email");
  let email = $state(""), code = $state(""), shown = $state(""), isNew = $state(false), agree = $state(false);
  let busy = $state(false), err = $state("");

  function fail(e?: string) {
    err = e === "email" ? tx.errEmail : e === "code" ? tx.errCode : e === "wait" ? tx.errWait : e === "full" ? tx.errFull : e === "mail" ? tx.errMail : e === "agree" ? tx.need : tx.err;
  }
  async function sendCode(ev: Event) {
    ev.preventDefault(); err = ""; busy = true;
    const r = await post("code", { email, lang: $lang }).catch(() => ({ ok: false } as { ok: boolean; error?: string }));
    busy = false;
    if (!r.ok) return fail((r as { error?: string }).error);
    isNew = false; shown = (r as { code?: string }).code ?? ""; step = "code";
  }
  async function signIn(ev: Event) {
    ev.preventDefault(); err = "";
    if (isNew && !agree) return fail("agree");
    busy = true;
    const r = await post("login", { email, code, agree }).catch(() => ({ ok: false } as { ok: boolean; error?: string }));
    if (!r.ok) {
      busy = false;
      // First sign-in with this e-mail: show the agreement now (the code stays valid).
      if ((r as { error?: string }).error === "agree" && !isNew) { isNew = true; return; }
      return fail((r as { error?: string }).error);
    }
    location.reload();
  }
</script>

<main class="wrap">
  <div class="card">
    <div class="brand"><img src={brandLogo} alt="Peer Craft" /></div>
    <div class="langs">
      <button class:on={$lang === "en"} onclick={() => lang.set("en")}>EN</button>
      <button class:on={$lang === "tr"} onclick={() => lang.set("tr")}>TR</button>
      <button class:on={$lang === "fr"} onclick={() => lang.set("fr")}>FR</button>
    </div>
    <h1>{tx.title}</h1>
    <p class="muted">{tx.sub}</p>

    {#if step === "email"}
      <form onsubmit={sendCode}>
        <label>{tx.email}<input type="email" autocomplete="email" required bind:value={email} placeholder="you@example.com" /></label>
        <button class="btn" disabled={busy}>{tx.send}</button>
      </form>
    {:else}
      <form onsubmit={signIn}>
        <p class="small">{tx.sent} <b>{email}</b></p>
        {#if shown}<p class="test">{tx.testCode} <b>{shown}</b></p>{/if}
        <label>{tx.code}<input inputmode="numeric" autocomplete="one-time-code" maxlength="6" required bind:value={code} placeholder="123456" /></label>
        {#if isNew}
          <div class="agree">
            <h2>{tx.agreeTitle}</h2>
            <ul><li>{tx.a1}</li><li>{tx.a2}</li><li>{tx.a3}</li></ul>
            <label class="tick"><input type="checkbox" bind:checked={agree} /> <span>{tx.agree}</span></label>
          </div>
        {/if}
        <button class="btn" disabled={busy}>{tx.go}</button>
        <button type="button" class="ghost" disabled={busy} onclick={() => { step = "email"; code = ""; err = ""; }}>{tx.back}</button>
      </form>
    {/if}
    {#if busy && step === "code"}<p class="muted small">{tx.busy}</p>{/if}
    {#if err}<p class="bad">{err}</p>{/if}
    <p class="app small">{tx.app} <a href={SITE_URL + "/download"}>{tx.appLink}</a></p>
  </div>
</main>

<style>
  .wrap { min-height: var(--fullh, 100vh); display: grid; place-items: center; padding: 24px; background: var(--side); box-sizing: border-box; }
  .card { position: relative; width: 100%; max-width: 480px; background: var(--bg); border: 1px solid var(--line); border-radius: 20px; padding: 32px; box-sizing: border-box; }
  .brand { margin-bottom: 18px; } .brand img { display: block; height: 44px; width: auto; filter: none; }
  .langs { position: absolute; top: 28px; right: 28px; display: flex; gap: 4px; }
  .langs button { border: 1px solid var(--line); background: none; border-radius: 8px; padding: 4px 8px; cursor: pointer; color: var(--soft); font-size: 13px; }
  .langs button.on { color: var(--ink); border-color: var(--ink); }
  h1 { font-size: 24px; margin: 0 0 6px; }
  h2 { font-size: 16px; margin: 0 0 8px; }
  form { display: grid; gap: 14px; margin-top: 20px; }
  label { display: grid; gap: 6px; font-weight: 600; font-size: 14px; }
  .muted { color: var(--soft); margin: 0; }
  .small { font-size: 14px; }
  .test { background: var(--warnbg); padding: 10px 12px; border-radius: 10px; margin: 0; }
  .agree { background: var(--card); border-radius: 14px; padding: 16px; }
  .agree ul { margin: 0 0 12px; padding-left: 18px; display: grid; gap: 8px; font-size: 14px; line-height: 1.45; }
  .tick { display: flex; gap: 10px; align-items: flex-start; font-weight: 600; }
  .tick input { width: 20px; height: 20px; margin: 0; flex: none; }
  .ghost { background: none; border: none; color: var(--soft); cursor: pointer; text-decoration: underline; }
  .bad { color: var(--bad); margin: 12px 0 0; }
  .app { margin: 22px 0 0; color: var(--soft); border-top: 1px solid var(--line); padding-top: 16px; }
  .app a { color: var(--blue); }
</style>
