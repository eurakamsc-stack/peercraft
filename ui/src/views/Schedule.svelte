<script lang="ts">
  // Which days the seller prepares orders; ship-by dates skip the other days.
  import { saveSchedule, schedule } from "../lib/api";
  import { t } from "../lib/i18n";

  let s = $state(schedule());
  let pick = $state("");
  let saved = $state(false);
  const names = [1, 2, 3, 4, 5, 6, 0].map(d => [d, new Date(2024, 0, 7 + d).toLocaleDateString(undefined, { weekday: "short" })] as const);
  function toggle(d: number) { s.days = s.days.includes(d) ? s.days.filter(x => x !== d) : [...s.days, d]; store(); }
  function addOff() { if (pick && !s.off.includes(pick)) { s.off = [...s.off, pick].sort(); pick = ""; store(); } }
  function store() { if (!s.days.length) s.days = [1, 2, 3, 4, 5]; saveSchedule($state.snapshot(s)); saved = true; setTimeout(() => (saved = false), 1500); }
</script>

<div class="panel">
  <h2>{$t("schedTitle")}</h2>
  <p class="muted">{$t("schedHelp")}</p>
  <div class="days" role="group" aria-label={$t("schedTitle")}>
    {#each names as [d, n]}<button aria-pressed={s.days.includes(d)} class:on={s.days.includes(d)} onclick={() => toggle(d)}>{n}</button>{/each}
  </div>
  <label>{$t("schedOff")}
    <span class="row"><input type="date" bind:value={pick} /><button class="ghost" disabled={!pick} onclick={addOff}>{$t("add")}</button></span></label>
  {#if s.off.length}
    <ul>{#each s.off as o}<li>{new Date(o + "T12:00").toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "long", year: "numeric" })}
      <button class="x" aria-label={$t("delete")} onclick={() => { s.off = s.off.filter(x => x !== o); store(); }}>×</button></li>{/each}</ul>
  {/if}
  {#if saved}<p class="ok small">✓ {$t("savedShop")}</p>{/if}
</div>

<style>
  .panel { display: grid; gap: 12px; max-width: 560px; margin-bottom: 28px; }
  .days { display: flex; gap: 6px; flex-wrap: wrap; }
  .days button { border: 1px solid var(--line); background: none; color: var(--ink); font: inherit; font-weight: 600; padding: 8px 14px; border-radius: 999px; cursor: pointer; }
  .days button.on { background: var(--ink); color: var(--bg); border-color: var(--ink); }
  label { display: grid; gap: 6px; font-weight: 600; }
  .row { display: flex; gap: 8px; }
  ul { list-style: none; padding: 0; margin: 0; display: flex; gap: 8px; flex-wrap: wrap; }
  li { border: 1px solid var(--line); border-radius: 999px; padding: 4px 6px 4px 12px; display: flex; gap: 6px; align-items: center; }
  .x { border: 0; background: none; color: var(--ink); cursor: pointer; font-size: 18px; line-height: 1; }
  .ok { color: var(--ok); }
</style>
