<script lang="ts">
  // "Pick from a ready list" for one option of a listing: choose a list, untick what you don't
  // sell, and it fills the option's name and choices. The seller can still edit them by hand.
  import { fill, lang, t } from "../lib/i18n";
  import { LIST_LANGS, listsFor, type OptList } from "../lib/optlists";
  let { category, use }: { category: string; use: (name: string, values: string[]) => void } = $props();
  const LKEY = "peercraft.listLang";
  let open = $state(false), k = $state("");
  let ll = $state((() => { try { return localStorage.getItem(LKEY) || $lang; } catch { return $lang; } })());
  let on = $state<number[]>([]);
  let lists = $derived(listsFor(category));
  let list = $derived<OptList | undefined>(lists.find(x => x.k === k));
  let vals = $derived(list ? list.values(ll) : []);
  function choose(x: string) { k = x; on = (lists.find(l => l.k === x)?.values(ll) ?? []).map((_, i) => i); }
  function pickLang(x: string) { ll = x; try { localStorage.setItem(LKEY, x); } catch {} }
  const flip = (i: number) => (on = on.includes(i) ? on.filter(x => x !== i) : [...on, i].sort((a, b) => a - b));
  function add() { if (!list) return; use(list.name[ll] ?? list.name.en, on.map(i => vals[i])); open = false; k = ""; }
</script>

{#if !open}
  <button type="button" class="link" onclick={() => (open = true)}>☰ {$t("olOpen")}</button>
{:else}
  <div class="ol">
    <div class="oltop">
      <label>{$t("olWhich")}<select value={k} onchange={e => choose(e.currentTarget.value)}>
        <option value="">{$t("attrPick")}</option>
        {#each lists as l (l.k)}<option value={l.k}>{$t(("ol_" + l.k) as any)}</option>{/each}</select></label>
      <label>{$t("olLang")}<select value={ll} onchange={e => pickLang(e.currentTarget.value)}>
        {#each LIST_LANGS as [c, n]}<option value={c}>{n}</option>{/each}</select></label>
    </div>
    {#if list}
      <p class="muted small">{$t("olHelp")} <button type="button" class="link" onclick={() => (on = on.length ? [] : vals.map((_, i) => i))}>{$t(on.length ? "olNone" : "olAll")}</button></p>
      <div class="olv" role="group" aria-label={$t("optValues")}>
        {#each vals as v, i}<button type="button" class="chip" aria-pressed={on.includes(i)} onclick={() => flip(i)}>{v}</button>{/each}
      </div>
    {/if}
    <div class="olb">
      <button type="button" class="btn sm" disabled={!list || !on.length} onclick={add}>{fill($t("olUse"), on.length)}</button>
      <button type="button" class="link" onclick={() => { open = false; k = ""; }}>{$t("cancel")}</button>
    </div>
  </div>
{/if}

<style>
  .ol { border: 1px solid var(--line); border-radius: 12px; padding: 14px; margin: 8px 0 14px; display: grid; gap: 12px; }
  .oltop { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); gap: 12px; }
  .ol p { margin: 0; }
  .olv { display: flex; flex-wrap: wrap; gap: 8px; }
  .chip { border: 1px solid var(--line); background: var(--bg); color: inherit; border-radius: 999px; padding: 6px 12px; font: inherit; cursor: pointer; }
  .chip[aria-pressed="true"] { background: var(--ink, #222); color: var(--bg, #fff); border-color: transparent; }
  .olb { display: flex; gap: 14px; align-items: center; }
  @media (max-width: 640px) { .oltop { grid-template-columns: minmax(0, 1fr); } }
</style>
