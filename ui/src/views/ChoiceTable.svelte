<script lang="ts">
  // Listing form: "Prices vary by ..." or "Track stock for each ...", with one row per combination.
  import { MAX_COMBINATIONS, type ProductOption } from "../lib/api";
  import { comboKey, follow, following, howMany, rowsOf, type Choices } from "../lib/choices";
  import { fill, t } from "../lib/i18n";
  let { options, value = $bindable(), kind, head, placeholder }: { options: ProductOption[]; value: Choices; kind: "price" | "stock"; head: string; placeholder: string } = $props();
  let on = $derived(following(value, options));
  let rows = $derived(rowsOf(value, options));
  let total = $derived(howMany(options, on));
  let all = $state("");
  function setAll() { for (const r of rows) { const k = comboKey(r); if (!value.off[k]) value.v[k] = all.trim(); } all = ""; }
</script>

<div class="checks">
  {#each options as o, i (i)}
    {#if o.name && o.values.length}
      <label class="check"><input type="checkbox" checked={on.includes(i)} onchange={e => (value = follow($state.snapshot(value), options, i, e.currentTarget.checked))} /> {fill($t(kind === "price" ? "varyPrice" : "varyStock"), o.name)}</label>
    {/if}
  {/each}
</div>
{#if on.length && total > MAX_COMBINATIONS}
  <p class="err">{fill($t("combosMany"), total, MAX_COMBINATIONS)}</p>
{:else if rows.length}
  {#if rows.length > 3}
    <div class="all"><input bind:value={all} inputmode={kind === "price" ? "decimal" : "numeric"} {placeholder} aria-label={$t("combosAll")} /><button type="button" class="ghost sm" disabled={!all.trim()} onclick={setAll}>{$t("combosAll")}</button></div>
  {/if}
  <div class="box"><table class="vary">
    <thead><tr>{#each on as i}<th>{options[i].name}</th>{/each}<th>{head}</th>{#if kind === "price"}<th>{$t("comboSold")}</th>{/if}</tr></thead>
    <tbody>
      {#each rows as r (comboKey(r))}
        {@const k = comboKey(r)}
        <tr class:off={value.off[k]}>{#each r as v}<td>{v}</td>{/each}
          <td><input bind:value={value.v[k]} disabled={kind === "price" && value.off[k]} inputmode={kind === "price" ? "decimal" : "numeric"} {placeholder} aria-label={`${r.join(" · ")} ${head}`} /></td>
          {#if kind === "price"}<td><input type="checkbox" checked={!value.off[k]} onchange={e => (value.off[k] = !e.currentTarget.checked)} aria-label={`${r.join(" · ")} ${$t("comboSold")}`} /></td>{/if}</tr>
      {/each}
    </tbody>
  </table></div>
{/if}

<style>
  .checks { display: flex; flex-wrap: wrap; gap: 8px 20px; margin: 10px 0; }
  .check { display: flex; gap: 8px; align-items: center; font-weight: 600; } .check input { width: auto; margin: 0; }
  .all { display: flex; gap: 10px; margin: 6px 0; } .all input { max-width: 140px; }
  .box { max-height: 420px; overflow: auto; border: 1px solid var(--line); border-radius: 10px; margin-bottom: 14px; }
  table { border-collapse: collapse; width: 100%; }
  th, td { text-align: left; padding: 6px 12px; } th { position: sticky; top: 0; background: var(--bg); border-bottom: 1px solid var(--line); }
  td input:not([type="checkbox"]) { width: 110px; }
  .off td:not(:last-child) { opacity: .5; }
</style>
