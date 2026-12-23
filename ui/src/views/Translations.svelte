<script lang="ts">
  // Listing form: the seller's own translations of the title and description.
  import { fill, lang, t } from "../lib/i18n";
  import { MAX_MORE, moreSize, readMore, SITE_LANGS, withMore, type Translation } from "../lib/more";
  let { more = $bindable(""), title = "", description = "" }: { more?: string; title?: string; description?: string } = $props();

  let tr = $derived(readMore(more).tr ?? {});
  let left = $derived(SITE_LANGS.filter(l => !tr[l]));
  const name = (l: string) => { try { const n = new Intl.DisplayNames([$lang], { type: "language" }).of(l) ?? l; return n.charAt(0).toUpperCase() + n.slice(1); } catch { return l; } };
  function put(l: string, v: Translation | null) {
    const all = { ...tr };
    if (v) all[l] = v; else delete all[l];
    more = withMore(more, { tr: Object.keys(all).length ? all : undefined });
  }
  let used = $derived(Math.round((moreSize(more) / MAX_MORE) * 100));
</script>

<details class="trs" open={Object.keys(tr).length > 0}>
  <summary>{$t("trTitle")}</summary>
  <p class="muted small">{$t("trHelp")}</p>
  {#each Object.entries(tr) as [l, x] (l)}
    <div class="one">
      <div class="hd"><b>{name(l)}</b><button type="button" class="link danger" onclick={() => put(l, null)}>{$t("delete")}</button></div>
      <label>{$t("title")}<input lang={l} value={x.t} placeholder={title} maxlength="140" oninput={e => put(l, { ...x, t: e.currentTarget.value })} /></label>
      <label>{$t("description")}<textarea lang={l} rows="5" value={x.d} placeholder={description} maxlength="5000" oninput={e => put(l, { ...x, d: e.currentTarget.value })}></textarea></label>
      {#if !x.t.trim()}<p class="muted small">{$t("trNeedsTitle")}</p>{/if}
    </div>
  {/each}
  {#if left.length}
    <select aria-label={$t("trAdd")} value="" onchange={e => { const l = e.currentTarget.value; e.currentTarget.value = ""; if (l) put(l, { t: "", d: "" }); }}>
      <option value="">+ {$t("trAdd")}</option>
      {#each left as l}<option value={l}>{name(l)}</option>{/each}
    </select>
  {/if}
  {#if used > 60}<p class="small" class:err={used > 100} class:muted={used <= 100}>{used > 100 ? $t("trTooLong") : fill($t("trRoom"), used)}</p>{/if}
</details>

<style>
  .trs { border: 1px solid var(--line); border-radius: 12px; padding: 12px 16px; display: grid; }
  .trs summary { cursor: pointer; font-weight: 700; }
  .one { display: grid; gap: 8px; border-top: 1px solid var(--line); padding: 12px 0; }
  .hd { display: flex; justify-content: space-between; }
  select { width: auto; }
</style>
