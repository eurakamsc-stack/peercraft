<script lang="ts">
  import { SITE as SITE_URL } from "../lib/site";
  // Site footer, like Etsy's: a mission line, four link columns, language.
  import { LANGS, fill, lang, t, type Lang } from "../lib/i18n";
  import { computers } from "../lib/peers";
  let { go }: { go: (v: any) => void } = $props();
  const site = SITE_URL;
  type L = [string, string | (() => void)];
  let cols = $derived<[string, L[]][]>([
    [$t("fShop"), [[$t("discover"), () => go("discover")], [$t("purchases"), () => go("orders")], [$t("messages"), () => go("msgs")], [$t("fWebShop"), `${site}/shop/`]]],
    [$t("fSell"), [[$t("manager"), () => go("dash")], [$t("listings"), () => go("shop")], [$t("fImport"), () => go("shop")], [$t("marketing"), () => go("marketing")]]],
    [$t("fAbout"), [["PeerCraft", `${site}/#what`], [$t("fHow"), `${site}/#how`], [$t("fCode"), "https://github.com/eurakamsc-stack/peercraft"], ["Holochain", "https://www.holochain.org/"]]],
    [$t("help"), [[$t("fHelpCenter"), () => go("help")], [$t("fFaq"), `${site}/help/`], [$t("fForum"), "https://discord.gg/eh3kmd5rcR"], [$t("reportsNav"), () => go("reports")], [$t("fContact"), `${site}/contact/?from=app`]]],
  ]);
</script>

<footer>
  <div class="in">
    <div class="mission">
      <p class="slogan">{$t("slogan")}</p>
      <p class="sub">{$t("sloganSub")}</p>
    </div>
    <nav class="cols" aria-label={$t("fNav")}>
      {#each cols as [h, links]}
        <div>
          <h2>{h}</h2>
          <ul>
            {#each links as [label, to]}
              <li>{#if typeof to === "string"}<a href={to} target="_blank" rel="noreferrer">{label}</a>{:else}<button onclick={() => { to(); window.scrollTo?.({ top: 0 }); }}>{label}</button>{/if}</li>
            {/each}
          </ul>
        </div>
      {/each}
    </nav>
  </div>
  <div class="bar">
    <div class="in2">
      <select aria-label="Language" value={$lang} onchange={e => lang.set((e.target as HTMLSelectElement).value as Lang)}>
        {#each LANGS as [v, name]}<option value={v}>🌐 {name}</option>{/each}
      </select>
      <span>© {new Date().getFullYear()} PeerCraft · {__APP_VERSION__ === "web" ? "web" : "v" + __APP_VERSION__}</span>
      <span>{$t("fNoMiddle")}</span>
      {#if $computers.n > 1}<span title={$t("pcHelp")}>{fill($t($computers.more ? "pcMore" : "pcAbout"), $computers.n)}</span>{/if}
    </div>
  </div>
</footer>

<style>
  footer { background: #1f3b33; color: #f3efe6; margin-top: 56px; }
  .in { max-width: 1400px; margin: 0 auto; padding: 56px max(16px, 2.4vw) 40px; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr); gap: 48px; }
  @media (max-width: 900px) { .in { grid-template-columns: 1fr; } }
  .slogan { font-family: "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif; font-size: clamp(32px, 3.6vw, 52px); line-height: 1.08; letter-spacing: -.015em; margin: 0 0 18px; max-width: 14ch; }
  .sub { margin: 0; max-width: 42ch; line-height: 1.55; color: #c9d6cf; font-size: 16px; }
  .cols { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 24px; }
  @media (max-width: 640px) { .cols { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  h2 { font-size: 16px; font-weight: 700; letter-spacing: 0; margin: 6px 0 14px; color: #fff; }
  ul { list-style: none; padding: 0; margin: 0; display: grid; gap: 10px; }
  a, button { all: unset; cursor: pointer; color: #dfe7e2; font-size: 15px; line-height: 1.35; }
  a:hover, button:hover { color: #fff; text-decoration: underline; text-underline-offset: 3px; }
  a:focus-visible, button:focus-visible { outline: 3px solid #ffb38f; outline-offset: 3px; }
  .bar { background: #17302a; }
  .in2 { max-width: 1400px; margin: 0 auto; padding: 14px max(16px, 2.4vw); display: flex; gap: 22px; align-items: center; flex-wrap: wrap; font-size: 14px; color: #c9d6cf; }
  select { width: auto; background: transparent; color: #fff; border: 1px solid #4d6a60; border-radius: 999px; padding: 8px 14px; min-height: 40px; }
  select option { color: #111; }
</style>
