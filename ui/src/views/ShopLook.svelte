<script lang="ts">
  // Settings > Info & appearance: the shop's look (colour, slideshow / collage banner,
  // featured layout). Free for every shop; saved on peer-craft.com (lib/look.ts).
  import type { Item, Product } from "../lib/api";
  import { imageToDataUrl } from "../lib/files";
  import { fill, t } from "../lib/i18n";
  import { BASE_COLORS, contrast, emptyLook, loadLook, lookImageUrl, saveLook, suggestColors, textOn, uploadLookImage, type Look } from "../lib/look";
  import LookBanner from "./LookBanner.svelte";

  let { storeId, banner = "", logo = "", products = [], sections = [] }:
    { storeId: string; banner?: string; logo?: string; products?: Item<Product>[]; sections?: string[] } = $props();

  let look = $state<Look>(emptyLook());
  let suggested = $state<string[]>([]);
  let busy = $state(false);
  let uploading = $state(-1);
  let msg = $state("");
  let ok = $state(false);

  $effect(() => { const id = storeId; loadLook(id, true).then(l => { if (l) look = l; }); });
  $effect(() => { suggestColors([banner, logo]).then(c => (suggested = c)); });

  let colors = $derived([...new Set([...suggested, ...BASE_COLORS])].slice(0, 12));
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
  function removePhoto(i: number) { look.banner.images.splice(i, 1); }
  function toggleSec(name: string) {
    const k = "s:" + name, items = look.featured.items;
    look.featured.items = items.includes(k) ? items.filter(x => x !== k) : [...items, k].slice(0, 5);
  }
  async function save() {
    msg = ""; ok = false; busy = true;
    try { look = await saveLook(storeId, $state.snapshot(look) as Look); ok = true; }
    catch (err: any) { msg = err?.message === "Failed to fetch" ? $t("lkOffline") : err?.message ?? String(err); }
    busy = false;
  }
</script>

<section class="look">
  <div class="lh"><h2>{$t("lkTitle")}</h2><span class="free">{$t("lkFree")}</span></div>
  <p class="muted">{$t("lkIntro")}</p>

  <h3>{$t("lkColor")}</h3>
  <p class="muted small">{$t("lkColorHelp")}</p>
  <div class="sw" role="radiogroup" aria-label={$t("lkColor")}>
    <button class="swatch none" role="radio" aria-checked={!look.color} title={$t("lkNoColor")} onclick={() => (look.color = "")}>⌀</button>
    {#each colors as c}
      <button class="swatch" role="radio" aria-checked={look.color === c} aria-label={c} style="background:{c}" onclick={() => (look.color = c)}></button>
    {/each}
    <label class="custom">{$t("lkCustom")}<input type="color" value={look.color || "#1f3b33"} oninput={e => (look.color = (e.target as HTMLInputElement).value)} /></label>
  </div>
  {#if lowContrast}<p class="warn small">{$t("lkLowContrast")}</p>{/if}

  <h3>{$t("lkBanner")}</h3>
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
            <button class="link danger" onclick={() => removePhoto(i)}>{$t("delete")}</button>
          {/if}
        </div>
      {/each}
    </div>
    {#if look.banner.kind === "collage" && look.banner.images.length < 2}<p class="warn small">{$t("lkNeed2")}</p>{/if}
  {/if}

  <h3>{$t("lkFeatured")}</h3>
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

  <h3>{$t("lkPreview")}</h3>
  <div class="prev" style={look.color ? `--sc:${look.color};--sct:${textOn(look.color)}` : ""}>
    <LookBanner {look} {storeId} fallback={banner} />
    <div class="phead" class:colored={!!look.color}>
      <div class="plogo">{#if logo}<img src={logo} alt="" />{/if}</div>
      <div><b>…</b><div class="pbtn">♡</div></div>
    </div>
  </div>

  <div class="row">
    <button class="btn" onclick={save} disabled={busy || uploading >= 0 || (look.banner.kind === "collage" && look.banner.images.length < 2)}>{busy ? $t("saving") : $t("lkSave")}</button>
    {#if ok}<span class="okm">✓ {$t("lkSaved")}</span>{/if}
  </div>
  {#if msg}<p class="err">{msg}</p>{/if}
</section>

<style>
  .look { margin-top: 26px; padding-top: 18px; border-top: 1px solid var(--line); display: grid; gap: 10px; }
  .lh { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
  .lh h2 { margin: 0; }
  .free { background: var(--okbg); color: var(--oktx); border-radius: 999px; padding: 4px 12px; font-weight: 700; font-size: 13px; }
  h3 { margin: 14px 0 0; }
  .sw { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
  .swatch { width: 40px; height: 40px; border-radius: 50%; border: 2px solid var(--line); cursor: pointer; padding: 0; }
  .swatch[aria-checked="true"] { outline: 3px solid var(--ink); outline-offset: 2px; }
  .swatch.none { background: var(--bg); color: var(--soft); font-size: 18px; }
  .custom { display: flex; align-items: center; gap: 8px; font-size: 14px; margin-left: 6px; }
  .custom input { width: 44px; height: 36px; padding: 0; border: 0; background: none; }
  .warn { color: var(--warn, #9a5b00); }
  .kinds { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
  .kinds.two { grid-template-columns: repeat(2, minmax(0, 220px)); }
  @media (max-width: 700px) { .kinds { grid-template-columns: 1fr; } }
  .kind { all: unset; box-sizing: border-box; cursor: pointer; border: 1px solid var(--line); border-radius: 12px; padding: 12px; display: grid; gap: 4px; }
  .kind[aria-checked="true"] { border: 2px solid var(--ink); padding: 11px; }
  .kind:focus-visible { outline: 3px solid var(--blue); }
  .pic { display: grid; height: 46px; gap: 3px; border-radius: 6px; overflow: hidden; }
  .pic i { background: var(--hover); display: block; }
  .pic.one { grid-template-columns: 1fr; } .pic.one i + i { display: none; }
  .pic.carousel { grid-template-columns: 1fr; position: relative; } .pic.carousel i + i { display: none; }
  .pic.carousel::after { content: "• • • •"; position: absolute; bottom: 2px; left: 0; right: 0; text-align: center; font-size: 10px; color: var(--soft); }
  .pic.collage { grid-template-columns: repeat(3, 1fr); }
  .pic.frow { grid-template-columns: repeat(4, 1fr); } .pic.frow i:nth-child(5) { display: none; }
  .pic.fmixed { grid-template-columns: 2fr 1fr 1fr; grid-template-rows: 1fr 1fr; } .pic.fmixed i:first-child { grid-row: span 2; }
  .slots { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 12px; }
  .slot { border: 1px dashed var(--line); border-radius: 12px; padding: 10px; display: grid; gap: 6px; align-content: start; }
  .slot img { width: 100%; height: 90px; object-fit: cover; border-radius: 8px; }
  .up { cursor: pointer; font-weight: 600; color: var(--blue); }
  .up input { display: none; }
  .secs { display: flex; flex-wrap: wrap; gap: 6px 16px; }
  .prev { border: 1px solid var(--line); border-radius: 12px; overflow: hidden; }
  .phead { display: flex; gap: 12px; align-items: center; padding: 12px; }
  .phead.colored { background: var(--sc); color: var(--sct); }
  .plogo { width: 48px; height: 48px; border-radius: 8px; background: var(--card); overflow: hidden; } .plogo img { width: 100%; height: 100%; object-fit: cover; }
  .pbtn { display: inline-block; margin-top: 4px; border: 1px solid currentColor; border-radius: 999px; padding: 2px 12px; }
  .row { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; margin-top: 6px; }
  .okm { color: var(--ok); font-weight: 600; }
</style>
