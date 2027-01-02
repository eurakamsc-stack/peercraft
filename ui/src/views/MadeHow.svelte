<script lang="ts">
  // Listing form: how the item was made, and whether AI helped. Kept in the listing's `more` (lib/more.ts).
  import { t } from "../lib/i18n";
  import { MADE, madeOf, readMore, withMore, type Made } from "../lib/more";
  let { more = $bindable("") }: { more?: string } = $props();
  const TX: Record<Made, [string, string]> = { hand: ["mdHand", "mdHandH"], design: ["mdDesign", "mdDesignH"], pick: ["mdPick", "mdPickH"], supply: ["mdSupply", "mdSupplyH"] };
  let now = $derived(madeOf({ more }));
</script>

<div class="mh" role="group" aria-label={$t("mdTitle")}>
  <b>{$t("mdTitle")}</b>
  <p class="muted small">{$t("mdHelp")}</p>
  <div class="opts">
    {#each MADE as k}<button type="button" aria-pressed={now === k} onclick={() => (more = withMore(more, { made: now === k ? undefined : k }))}><b>{$t(TX[k][0] as any)}</b><span>{$t(TX[k][1] as any)}</span></button>{/each}
  </div>
  <label class="ai"><input type="checkbox" checked={readMore(more).ai === 1} onchange={e => (more = withMore(more, { ai: e.currentTarget.checked ? 1 : undefined }))} /> {$t("mdAi")}</label>
</div>

<style>
  .mh { display: grid; gap: 8px; margin: 14px 0; } p { margin: 0; }
  .opts { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(210px, 100%), 1fr)); gap: 10px; }
  button { display: grid; gap: 4px; align-content: start; text-align: left; font: inherit; color: inherit; background: var(--bg, #fff); border: 1px solid var(--line); border-radius: 14px; padding: 12px 14px; cursor: pointer; }
  button span { color: var(--soft); font-size: 13px; line-height: 1.4; }
  button[aria-pressed="true"] { border-color: var(--ink); box-shadow: inset 0 0 0 1px var(--ink); }
  button:focus-visible { outline: 3px solid var(--blue); outline-offset: 2px; }
  .ai { display: flex; gap: 10px; align-items: center; } .ai input { width: auto; }
</style>
