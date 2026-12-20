<script lang="ts">
  // The shop banner as the seller set it: one photo, a slideshow or a collage (lib/look.ts).
  import { lookImageUrl, type Look } from "../lib/look";

  let { look, storeId, fallback = "", onlink = () => {}, small = false }:
    { look: Look | null; storeId: string; fallback?: string; onlink?: (link: string) => void; small?: boolean } = $props();

  let imgs = $derived(look?.banner.kind !== "one" ? look?.banner.images ?? [] : []);
  let kind = $derived(imgs.length ? look!.banner.kind : "one");
  let at = $state(0);
  let paused = $state(false);
  $effect(() => {
    if (kind !== "carousel" || imgs.length < 2) return;
    const n = imgs.length;
    const id = setInterval(() => { if (!paused) at = (at + 1) % n; }, 5000);
    return () => clearInterval(id);
  });
  $effect(() => { if (at >= imgs.length) at = 0; });
</script>

{#if kind === "carousel"}
  <div class="lb car" class:small role="region" aria-roledescription="carousel" onmouseenter={() => (paused = true)} onmouseleave={() => (paused = false)}>
    {#each imgs as im, i (im.id)}
      <button class="slide" class:on={i === at} tabindex={i === at && im.link ? 0 : -1} aria-hidden={i !== at} disabled={!im.link} onclick={() => onlink(im.link)}>
        <img src={lookImageUrl(storeId, im.id)} alt={im.text} style="object-position:{im.x}% {im.y}%" />
        {#if im.text}<span class="cap">{im.text}</span>{/if}
      </button>
    {/each}
    {#if imgs.length > 1}
      <button class="arr l" aria-label="Previous" onclick={() => (at = (at - 1 + imgs.length) % imgs.length)}>‹</button>
      <button class="arr r" aria-label="Next" onclick={() => (at = (at + 1) % imgs.length)}>›</button>
      <div class="dots">{#each imgs as _, i}<button aria-label={String(i + 1)} aria-current={i === at} onclick={() => (at = i)}></button>{/each}</div>
    {/if}
  </div>
{:else if kind === "collage"}
  <div class="lb col" class:small style="grid-template-columns:repeat({imgs.length},1fr)">
    {#each imgs as im (im.id)}
      <button class="tile" disabled={!im.link} onclick={() => onlink(im.link)}><img src={lookImageUrl(storeId, im.id)} alt={im.text} style="object-position:{im.x}% {im.y}%" /></button>
    {/each}
  </div>
{:else if fallback}
  <div class="lb" class:small><img src={fallback} alt="" /></div>
{/if}

<style>
  .lb { position: relative; height: clamp(150px, 21vw, 400px); overflow: hidden; background: var(--card); }
  /* Preview in a narrow column: same shape as the wide banner (about 4 : 1). */
  .lb.small { height: auto; aspect-ratio: 4 / 1; }
  .lb img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .slide, .tile { all: unset; display: block; width: 100%; height: 100%; }
  .slide:not(:disabled), .tile:not(:disabled) { cursor: pointer; }
  .slide { position: absolute; inset: 0; opacity: 0; transition: opacity .6s; }
  .slide.on { opacity: 1; z-index: 1; }
  .cap { position: absolute; right: 16px; bottom: 16px; background: #000a; color: #fff; padding: 8px 14px; border-radius: 999px; font-weight: 600; }
  .arr { position: absolute; top: 50%; transform: translateY(-50%); z-index: 2; width: 44px; height: 44px; border-radius: 50%; border: 0; background: #fffd; color: #222; font-size: 26px; cursor: pointer; }
  .arr.l { left: 14px; } .arr.r { right: 14px; }
  .dots { position: absolute; left: 0; right: 0; bottom: 12px; z-index: 2; display: flex; justify-content: center; gap: 8px; }
  .dots button { width: 10px; height: 10px; border-radius: 50%; border: 0; background: #fff9; padding: 0; cursor: pointer; }
  .dots button[aria-current="true"] { background: #fff; transform: scale(1.3); }
  .col { display: grid; gap: 3px; }
  .slide:focus-visible, .tile:focus-visible, .arr:focus-visible { outline: 3px solid var(--blue); outline-offset: -3px; }
</style>
