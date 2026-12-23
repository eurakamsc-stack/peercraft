<script lang="ts">
  // Pieces of the shop home editor (MyShop, Info & appearance): colour row, banner style
  // and featured area. The look itself lives in MyShop and is saved with its Save button.
  import type { Item, Product } from "../lib/api";
  import { imageToDataUrl } from "../lib/files";
  import { fill, t } from "../lib/i18n";
  import { BASE_COLORS, contrast, emptyAbout, lookImageUrl, MAX_ABOUT_PHOTOS, MAX_TEAM, PLACES, placeUrl, suggestColors, textOn, uploadLookImage, videoUrl, type Look } from "../lib/look";

  let { look = $bindable(), show, storeId, banner = "", logo = "", products = [], sections = [] }:
    { look: Look; show: "color" | "banner" | "featured" | "links" | "about"; storeId: string; banner?: string; logo?: string; products?: Item<Product>[]; sections?: string[] } = $props();

  let suggested = $state<string[]>([]);
  let uploading = $state(-1);
  let msg = $state("");
  $effect(() => { if (show === "color") suggestColors([banner, logo]).then(c => (suggested = c)); });

  let colors = $derived([...new Set([...suggested, ...BASE_COLORS])].slice(0, 10));
  let lowContrast = $derived(!!look.color && contrast(look.color, textOn(look.color)) < 4.5);
  let maxFeat = $derived(look.featured.layout === "mixed" ? 5 : 4);
  let starred = $derived(products.filter(p => p.value.featured).length);

  async function addPhoto(i: number, e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (!f) return;
    msg = ""; uploading = i;
    try {
      const data = await imageToDataUrl(f, 1600);
      const id = await uploadLookImage(storeId, data);
      const img = { id, link: look.banner.images[i]?.link ?? "", text: look.banner.images[i]?.text ?? "", x: 50, y: 50 };
      if (i < look.banner.images.length) look.banner.images[i] = img; else look.banner.images.push(img);
    } catch (err: any) { msg = err?.message === "Failed to fetch" ? $t("lkOffline") : err?.message ?? String(err); }
    uploading = -1;
  }
  // "About" tab: a video address, workshop photos, the people behind the shop.
  $effect(() => { if (show === "about" && !look.about) look.about = emptyAbout(); });
  let badVideo = $state(false);
  function setVideo(el: HTMLInputElement) {
    const url = videoUrl(el.value);
    badVideo = !!el.value.trim() && !url;
    look.about!.video = url;
    if (url) el.value = url;
  }
  /** Uploads the chosen picture and hands its id over; `n` marks which button is busy. */
  async function upload(n: number, e: Event, max: number, done: (id: string) => void) {
    const el = e.target as HTMLInputElement, f = el.files?.[0];
    if (!f) return;
    msg = ""; uploading = n;
    try { done(await uploadLookImage(storeId, await imageToDataUrl(f, max))); }
    catch (err: any) { msg = err?.message === "Failed to fetch" ? $t("lkOffline") : err?.message ?? String(err); }
    uploading = -1; el.value = "";
  }
  let badPlace = $state("");
  function setPlace(k: string, el: HTMLInputElement) {
    const url = placeUrl(k, el.value);
    badPlace = el.value.trim() && !url ? k : "";
    look.links = { ...(look.links ?? {}), [k]: url };
    if (url) el.value = url;
  }
  function toggleSec(name: string) {
    const k = "s:" + name, items = look.featured.items;
    look.featured.items = items.includes(k) ? items.filter(x => x !== k) : [...items, k].slice(0, 5);
  }
</script>

{#if show === "color"}
  <div class="colors">
    <h2>{$t("lkColor")} <span class="free">{$t("lkFree")}</span></h2>
    <div class="sw" role="radiogroup" aria-label={$t("lkColor")}>
      <button class="swatch none" role="radio" aria-checked={!look.color} title={$t("lkNoColor")} aria-label={$t("lkNoColor")} onclick={() => (look.color = "")}>⌀</button>
      {#each colors as c}
        <button class="swatch" role="radio" aria-checked={look.color === c} aria-label={c} style="background:{c}" onclick={() => (look.color = c)}></button>
      {/each}
      <label class="custom" title={$t("lkCustom")}><span class="plus">+</span><input type="color" value={look.color || "#a8cdbd"} oninput={e => (look.color = (e.target as HTMLInputElement).value)} aria-label={$t("lkCustom")} /></label>
    </div>
    <p class="muted small">{$t("lkColorHelp")}</p>
    {#if lowContrast}<p class="warn small">{$t("lkLowContrast")}</p>{/if}
  </div>
{:else if show === "banner"}
  <div class="kinds" role="radiogroup" aria-label={$t("lkBanner")}>
    {#each [["one", "lkOne", "lkOneP"], ["carousel", "lkCarousel", "lkCarouselP"], ["collage", "lkCollage", "lkCollageP"]] as [k, l, p]}
      <button class="kind" role="radio" aria-checked={look.banner.kind === k} onclick={() => (look.banner.kind = k as Look["banner"]["kind"])}>
        <span class="pic {k}"><i></i><i></i><i></i></span><b>{$t(l as any)}</b><span class="small muted">{$t(p as any)}</span>
      </button>
    {/each}
  </div>
  {#if look.banner.kind !== "one"}
    <p class="muted small">{$t("lkSize")}</p>
    <div class="slots">
      {#each Array(Math.min(4, look.banner.images.length + 1)) as _, i}
        {@const im = look.banner.images[i]}
        <div class="slot">
          <b>{fill($t("lkPhoto"), i + 1)}</b>
          {#if im}<img src={lookImageUrl(storeId, im.id)} alt="" />{/if}
          <label class="up">{uploading === i ? $t("lkUploading") : im ? "↻ " + $t("lkAddPhoto") : "+ " + $t("lkAddPhoto")}
            <input type="file" accept="image/*" disabled={uploading >= 0} onchange={e => addPhoto(i, e)} /></label>
          {#if im}
            <label class="small">{$t("lkLinkTo")}
              <select bind:value={im.link}>
                <option value="">{$t("lkNoLink")}</option>
                {#if sections.length}<optgroup label={$t("lkSections")}>{#each sections as s}<option value={"s:" + s}>{s}</option>{/each}</optgroup>{/if}
                <optgroup label={$t("lkListings")}>{#each products as p}<option value={"p:" + p.key}>{p.value.title.slice(0, 70)}</option>{/each}</optgroup>
              </select></label>
            {#if look.banner.kind === "carousel"}<label class="small">{$t("lkCaption")}<input bind:value={im.text} maxlength="80" /></label>{/if}
            <button class="link danger" onclick={() => look.banner.images.splice(i, 1)}>{$t("delete")}</button>
          {/if}
        </div>
      {/each}
    </div>
    {#if look.banner.kind === "collage" && look.banner.images.length < 2}<p class="warn small">{$t("lkNeed2")}</p>{/if}
  {/if}
  {#if msg}<p class="err">{msg}</p>{/if}
{:else if show === "about"}
  {#if look.about}
    {@const a = look.about}
    <label>{$t("abVideo")}<input value={a.video} placeholder="https://www.youtube.com/watch?v=…" maxlength="300" onchange={e => setVideo(e.currentTarget)} /></label>
    {#if badVideo}<p class="warn small">{$t("abVideoBad")}</p>{:else}<p class="muted small">{$t("abVideoHelp")}</p>{/if}
    <b>{$t("abPhotos")}</b>
    <p class="muted small">{fill($t("abPhotosHelp"), MAX_ABOUT_PHOTOS)}</p>
    <div class="slots">
      {#each a.photos as p, i (p.id)}
        <div class="slot">
          <img class="tall" src={lookImageUrl(storeId, p.id)} alt="" />
          <label class="small">{$t("lkCaption")}<input bind:value={p.text} maxlength="140" /></label>
          <button class="link danger" onclick={() => a.photos.splice(i, 1)}>{$t("delete")}</button>
        </div>
      {/each}
      {#if a.photos.length < MAX_ABOUT_PHOTOS}
        <div class="slot"><label class="up">{uploading === 100 ? $t("lkUploading") : "+ " + $t("lkAddPhoto")}
          <input type="file" accept="image/*" disabled={uploading >= 0} onchange={e => upload(100, e, 1400, id => a.photos.push({ id, text: "" }))} /></label></div>
      {/if}
    </div>
    <b>{$t("abTeam")}</b>
    <p class="muted small">{$t("abTeamHelp")}</p>
    {#each a.team as p, i}
      <div class="slot person">
        <div class="prow">
          {#if p.id}<img class="face" src={lookImageUrl(storeId, p.id)} alt="" />{/if}
          <label class="up">{uploading === 200 + i ? $t("lkUploading") : (p.id ? "↻ " : "+ ") + $t("lkAddPhoto")}
            <input type="file" accept="image/*" disabled={uploading >= 0} onchange={e => upload(200 + i, e, 400, id => (p.id = id))} /></label>
          <button class="link danger" onclick={() => a.team.splice(i, 1)}>{$t("delete")}</button>
        </div>
        <label class="small">{$t("abName")}<input bind:value={p.name} maxlength="60" /></label>
        <label class="small">{$t("abRole")}<input bind:value={p.role} maxlength="80" placeholder={$t("abRolePh")} /></label>
        <label class="small">{$t("abBio")}<textarea rows="2" bind:value={p.text} maxlength="250"></textarea></label>
      </div>
    {/each}
    {#if a.team.length < MAX_TEAM}<button class="ghost" onclick={() => a.team.push({ id: "", name: "", role: "", text: "" })}>+ {$t("abAddPerson")}</button>{/if}
  {/if}
  {#if msg}<p class="err">{msg}</p>{/if}
{:else if show === "links"}
  <details class="links">
    <summary>{$t("plTitle")}</summary>
    <p class="muted small">{$t("plHelp")}</p>
    <div class="places">
      {#each PLACES as [k, name, ph]}
        <label class="small">{name || $t("plSite")}
          <input value={look.links?.[k] ?? ""} placeholder={ph} maxlength="200" onchange={e => setPlace(k, e.currentTarget)} />
          {#if badPlace === k}<span class="warn">{$t("plBad")}</span>{/if}</label>
      {/each}
    </div>
    <label class="small">{$t("thTitle")}
      <textarea rows="3" maxlength="500" placeholder={$t("thPh")} value={look.thanks ?? ""} oninput={e => (look.thanks = e.currentTarget.value)}></textarea></label>
    <p class="muted small">{$t("thHelp")}</p>
  </details>
{:else}
  <div class="kinds two" role="radiogroup" aria-label={$t("lkFeatured")}>
    {#each [["row", "lkRow"], ["mixed", "lkMixed"]] as [k, l]}
      <button class="kind" role="radio" aria-checked={look.featured.layout === k} onclick={() => (look.featured.layout = k as Look["featured"]["layout"])}>
        <span class="pic f{k}"><i></i><i></i><i></i><i></i><i></i></span><b>{$t(l as any)}</b>
      </button>
    {/each}
  </div>
  {#if sections.length}
    <p class="small"><b>{$t("lkFeatSecs")}</b></p>
    <div class="secs">{#each sections as s}<label class="check"><input type="checkbox" checked={look.featured.items.includes("s:" + s)} onchange={() => toggleSec(s)} /> {s}</label>{/each}</div>
  {/if}
  <p class="muted small">{fill($t("lkFeatHelp"), maxFeat)} ★ {starred}</p>
{/if}

<style>
  .links { border: 1px solid var(--line); border-radius: 14px; padding: 14px 18px; margin: 14px 0; }
  .links summary { cursor: pointer; font-weight: 700; }
  .links .places { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px; margin-bottom: 12px; }
  .links label { display: grid; gap: 4px; font-weight: 600; align-content: start; }
  .colors h2 { margin: 0 0 12px; font-size: 20px; display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .free { background: var(--okbg); color: var(--oktx); border-radius: 999px; padding: 3px 10px; font-weight: 700; font-size: 12px; }
  .sw { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; }
  .swatch { width: 56px; height: 56px; border-radius: 50%; border: 1px solid #0001; cursor: pointer; padding: 0; }
  .swatch[aria-checked="true"] { outline: 3px solid var(--ink); outline-offset: 3px; }
  .swatch.none { background: var(--bg); color: var(--soft); font-size: 20px; border: 1px solid var(--line); }
  .custom { position: relative; width: 56px; height: 56px; border-radius: 50%; border: 1px dashed var(--soft); display: grid; place-items: center; cursor: pointer; overflow: hidden; }
  .custom .plus { font-size: 24px; color: var(--soft); }
  .custom input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
  .warn { color: var(--warn, #9a5b00); }
  .kinds { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
  .kinds.two { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .kind { all: unset; box-sizing: border-box; cursor: pointer; border: 1px solid var(--line); border-radius: 12px; padding: 10px; display: grid; gap: 4px; align-content: start; font-size: 14px; }
  .kind[aria-checked="true"] { border: 2px solid var(--ink); padding: 9px; }
  .kind:focus-visible { outline: 3px solid var(--blue); }
  .pic { display: grid; height: 40px; gap: 3px; border-radius: 6px; overflow: hidden; }
  .pic i { background: var(--hover); display: block; }
  .pic.one { grid-template-columns: 1fr; } .pic.one i + i { display: none; }
  .pic.carousel { grid-template-columns: 1fr; position: relative; } .pic.carousel i + i { display: none; }
  .pic.carousel::after { content: "• • • •"; position: absolute; bottom: 2px; left: 0; right: 0; text-align: center; font-size: 10px; color: var(--soft); }
  .pic.collage { grid-template-columns: repeat(3, 1fr); }
  .pic.frow { grid-template-columns: repeat(4, 1fr); } .pic.frow i:nth-child(5) { display: none; }
  .pic.fmixed { grid-template-columns: 2fr 1fr 1fr; grid-template-rows: 1fr 1fr; } .pic.fmixed i:first-child { grid-row: span 2; }
  .slots { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
  .slot { border: 1px dashed var(--line); border-radius: 12px; padding: 10px; display: grid; gap: 6px; align-content: start; }
  .slot img { width: 100%; height: 70px; object-fit: cover; border-radius: 8px; }
  .slot img.tall { height: 130px; }
  .person { margin-bottom: 10px; } .prow { display: flex; gap: 14px; align-items: center; } .slot img.face { width: 56px; height: 56px; border-radius: 50%; }
  .up { cursor: pointer; font-weight: 600; color: var(--blue); }
  .up input { display: none; }
  .secs { display: flex; flex-wrap: wrap; gap: 6px 16px; }
</style>
