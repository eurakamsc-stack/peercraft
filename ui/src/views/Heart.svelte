<script lang="ts">
  import { favItems, toggle } from "../lib/favs";
  import { t } from "../lib/i18n";
  let { id }: { id: string } = $props();
  let on = $derived($favItems.includes(id));
</script>

<button class="heart" aria-pressed={on} aria-label={on ? $t("unfav") : $t("fav")} title={on ? $t("unfav") : $t("fav")}
  onclick={e => { e.stopPropagation(); e.preventDefault(); toggle(favItems, id); }}>
  <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.4-7.5-10.1A4.4 4.4 0 0 1 12 7.6a4.4 4.4 0 0 1 7.5 2.8c0 5.7-7.5 10.1-7.5 10.1z" fill={on ? "#d6336c" : "none"} stroke={on ? "#d6336c" : "currentColor"} stroke-width="2"/></svg>
</button>

<style>
  .heart { position: absolute; top: 10px; right: 10px; width: 40px; height: 40px; border-radius: 50%; border: 0; background: #fff; color: #111; display: grid; place-items: center; cursor: pointer; box-shadow: 0 1px 6px rgba(0,0,0,.15); z-index: 1; }
  .heart:hover { transform: scale(1.06); }
  .heart:focus-visible { outline: 3px solid var(--blue); }
</style>
