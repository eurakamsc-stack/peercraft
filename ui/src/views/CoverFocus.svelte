<script lang="ts">
  // Listing form: choose which part of the cover photo shows where listings are cut to a square.
  import { t } from "../lib/i18n";
  import { focusOf, readMore, withMore } from "../lib/more";
  let { more = $bindable(""), src }: { more?: string; src: string } = $props();

  let w = $state(0), h = $state(0);
  let box = $state<HTMLDivElement>();
  let focus = $derived<[number, number]>(focusOf({ more }) ? readMore(more).focus! : [50, 50]);
  // The visible square, in percent of the whole photo: only the long side can move.
  let side = $derived(Math.min(w, h));
  let frame = $derived({ x: (w - side) / (w || 1) * focus[0], y: (h - side) / (h || 1) * focus[1], w: side / (w || 1) * 100, h: side / (h || 1) * 100 });
  const wide = $derived(w > h);

  function set(v: number) {
    const n = Math.round(Math.min(100, Math.max(0, v)));
    const f: [number, number] = wide ? [n, 50] : [50, n];
    more = withMore(more, { focus: n === 50 ? undefined : f });
  }
  /** Puts the middle of the square where the finger is. */
  function at(e: PointerEvent) {
    if (!(e.buttons & 1)) return;
    const r = box!.getBoundingClientRect();
    const [pos, len, part] = wide ? [e.clientX - r.left, r.width, side / w] : [e.clientY - r.top, r.height, side / h];
    if (part < 1) set(((pos / len - part / 2) / (1 - part)) * 100);
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="cf" class:hide={!!w && w === h}>
  <div>
    <b>{$t("fcTitle")}</b>
    <p class="muted small">{$t("fcHelp")}</p>
    <div class="full" bind:this={box} onpointerdown={e => { box!.setPointerCapture(e.pointerId); at(e); }} onpointermove={at}>
      <img {src} alt="" draggable="false" onload={e => { const i = e.currentTarget as HTMLImageElement; w = i.naturalWidth; h = i.naturalHeight; }} />
      <span class="sq" style="left:{frame.x}%;top:{frame.y}%;width:{frame.w}%;height:{frame.h}%"></span>
    </div>
    <input type="range" min="0" max="100" aria-label={$t("fcTitle")} value={wide ? focus[0] : focus[1]} oninput={e => set(Number(e.currentTarget.value))} />
  </div>
  <div class="res"><span class="muted small">{$t("fcResult")}</span><img {src} alt="" style="object-position:{focus[0]}% {focus[1]}%" /></div>
</div>

<style>
  .cf { display: flex; gap: 24px; flex-wrap: wrap; align-items: end; margin: 14px 0; }
  .hide { display: none; }
  .full { position: relative; width: fit-content; max-width: 340px; overflow: hidden; border-radius: 10px; cursor: move; touch-action: none; line-height: 0; }
  .full img { max-width: 340px; max-height: 260px; display: block; user-select: none; }
  .sq { position: absolute; border: 2px solid #fff; box-shadow: 0 0 0 2000px #0009; border-radius: 4px; box-sizing: border-box; pointer-events: none; }
  input[type="range"] { width: 100%; max-width: 340px; margin-top: 10px; }
  .res { display: grid; gap: 6px; } .res img { width: 150px; height: 150px; object-fit: cover; border-radius: 12px; }
</style>
