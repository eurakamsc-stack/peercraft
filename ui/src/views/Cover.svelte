<script lang="ts">
  // `focus`: which part of the photo to keep when it is cut to a square (lib/more.ts).
  let { src = "", category = "templates", title = "", focus = "" }: { src?: string; category?: string; title?: string; focus?: string } = $props();
  const palette: Record<string, [string, string]> = {
    templates: ["#ffd24a", "#1b2b6b"], ebooks: ["#ff8a4c", "#fff4e6"], music: ["#1f3fbf", "#ffd24a"],
    fonts: ["#222222", "#ffb3c1"], art: ["#2f7d5b", "#fdebd2"], courses: ["#6d3fb8", "#e3ecff"],
    jewelry: ["#f3d9e1", "#7a2948"], ceramics: ["#e9dccb", "#7a4a2a"], candles: ["#fff1c9", "#8a5a00"],
    textiles: ["#d7e8e0", "#245c4a"], accessories: ["#2b2b2d", "#f2c6a0"], home: ["#e6e3f5", "#3c3480"],
    handmade_art: ["#ffe0cf", "#a63d1c"],
    clothing: ["#f6e4d4", "#6b3a1f"], shoes: ["#dfe7f2", "#23395d"], bags: ["#efe1c6", "#5a3d12"], bath: ["#e3f4f1", "#1e6b5e"],
    books: ["#f2ead8", "#3a2c1a"], craft: ["#fbe3ec", "#8b2252"], paper: ["#fff6d6", "#7a5c00"], wedding: ["#fbf3f3", "#9a4b5c"],
    kids: ["#e1f0ff", "#1f5fa8"], toys: ["#ffe6b3", "#b34700"], pets: ["#e8f1d8", "#3f6b1e"], electronics: ["#e4e4ea", "#2a2a40"], vintage: ["#efe4cf", "#6b4a2b"],
    other: ["#ecebe6", "#2b2b2d"],
  };
  let c = $derived(palette[category] ?? palette.templates);
</script>

{#if src && src.startsWith("data:image/")}
  <img {src} alt={title} style:object-position={focus || null} />
{:else}
  <svg viewBox="0 0 300 300" role="img" aria-label={title}>
    <rect width="300" height="300" fill={c[0]} />
    {#if category === "music"}
      <circle cx="150" cy="150" r="105" fill="#111" /><circle cx="150" cy="150" r="40" fill={c[1]} /><circle cx="150" cy="150" r="6" fill="#111" />
    {:else if category === "fonts"}
      <text x="150" y="190" text-anchor="middle" font-family="Georgia,serif" font-size="130" fill={c[1]}>Aa</text>
    {:else if category === "ebooks"}
      <rect x="75" y="45" width="150" height="210" rx="6" fill={c[1]} /><rect x="75" y="45" width="14" height="210" fill="#0002" />
      <rect x="105" y="85" width="95" height="10" rx="5" fill={c[0]} /><circle cx="152" cy="175" r="34" fill={c[0]} />
    {:else if category === "courses"}
      <rect x="45" y="70" width="210" height="135" rx="12" fill={c[1]} /><path d="M135 112v50l42-25z" fill={c[0]} />
    {:else if category === "art"}
      <rect x="75" y="45" width="150" height="210" fill={c[1]} stroke="#0002" stroke-width="10" />
      <path d="M150 230V120M150 165c-28-8-40-30-36-52 22 4 36 26 36 52zM150 190c22-8 40-26 40-48-22 3-40 22-40 48z" fill={c[0]} />
    {:else}
      <rect x="55" y="55" width="190" height="190" rx="10" fill={c[1]} />
      {#each [0, 1, 2, 3, 4] as r}<rect x="75" y={95 + r * 26} width="150" height="14" rx="4" fill={c[0]} opacity={0.3 + r * 0.12} />{/each}
    {/if}
  </svg>
{/if}

<style>
  img, svg { display: block; width: 100%; aspect-ratio: 1; object-fit: cover; }
</style>
