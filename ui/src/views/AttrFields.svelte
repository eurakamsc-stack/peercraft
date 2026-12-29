<script lang="ts">
  // "Details" part of the listing form: fields change with the category (lib/attrs.ts).
  import { fieldsFor, fieldName, valueName, typedBefore, UNITS, type Attrs } from "../lib/attrs";
  import { t, lang, fill } from "../lib/i18n";
  // `first`: how many fields show before "more"; `bare`: no heading (the listing wizard asks its own question).
  let { category, sub, attrs = $bindable(), first = 9, bare = false }: { category: string; sub: string; attrs: Attrs; first?: number; bare?: boolean } = $props();
  // "What it is" for subcategory Other has its own box under the subcategory list.
  let fields = $derived(fieldsFor(category, sub).filter(([k]) => k !== "other_kind"));
  // Long lists start with the first ones (and those already filled); the rest open with one click.
  let all = $state(false);
  const filled = (k: string) => attrs[k] != null && attrs[k] !== "" && !(Array.isArray(attrs[k]) && !(attrs[k] as string[]).length);
  let hidden = $derived(all || fields.length <= first + 2 ? 0 : fields.filter(([k], i) => i >= first && !filled(k)).length);
  let shown = $derived(hidden ? fields.filter(([k], i) => i < first || filled(k)) : fields);
  const many = (k: string) => (Array.isArray(attrs[k]) ? (attrs[k] as string[]) : []);
  function toggle(k: string, v: string, max: number) {
    const l = many(k);
    attrs[k] = l.includes(v) ? l.filter(x => x !== v) : l.length >= max ? l : [...l, v];
  }
  const sizeOf = (k: string, units: string[]) => {
    const v = attrs[k];
    return v && typeof v === "object" && !Array.isArray(v) ? v : { n: 0, u: units[0] };
  };
  function setSize(k: string, units: string[], n?: string, u?: string) {
    const cur = sizeOf(k, units);
    attrs[k] = { n: n === undefined ? cur.n : Number(n.replace(",", ".")) || 0, u: u ?? cur.u };
  }
</script>

{#if fields.length}
  <div class="attrs">
    {#if !bare}<h3>{$t("attrTitle")}</h3>
    <p class="muted small">{$t("attrHelp")}</p>{/if}
    <div class="grid">
    {#each shown as [k, f] (k)}
      <div class="af" class:wide={f.t === "many" || f.t === "yes" || f.t === "text"}>
        <span class="al" id={"al-" + k}>{fieldName(f, $lang)}{#if f.t === "many" && (f.max ?? 0) < (f.v?.length ?? 0)} <small class="muted">({fill($t("attrUpTo"), f.max ?? 1)})</small>{/if}</span>
        {#if f.t === "text"}
          {@const sug = [...new Set([...typedBefore(k), ...(f.sug ?? [])])]}
          <input aria-labelledby={"al-" + k} value={(attrs[k] as string) ?? ""} oninput={e => (attrs[k] = e.currentTarget.value)} maxlength="200" list={sug.length ? "sug-" + k : undefined} />
          {#if sug.length}<datalist id={"sug-" + k}>{#each sug as s}<option value={s}></option>{/each}</datalist>{/if}
        {:else if f.t === "one"}
          <select aria-labelledby={"al-" + k} value={(attrs[k] as string) ?? ""} onchange={e => (attrs[k] = e.currentTarget.value)}>
            <option value="">{$t("attrPick")}</option>
            {#each f.v ?? [] as v}<option value={v}>{valueName(v, $lang)}</option>{/each}
          </select>
        {:else if f.t === "many"}
          <div class="chips" role="group" aria-labelledby={"al-" + k}>
            {#each f.v ?? [] as v}
              <button type="button" class="chip" aria-pressed={many(k).includes(v)} onclick={() => toggle(k, v, f.max ?? 15)}>{valueName(v, $lang)}</button>
            {/each}
          </div>
        {:else if f.t === "yes"}
          <div class="chips" role="group" aria-labelledby={"al-" + k}>
            {#each [true, false] as b}
              <button type="button" class="chip" aria-pressed={attrs[k] === b} onclick={() => (attrs[k] === b ? delete attrs[k] : (attrs[k] = b))}>{valueName(b ? "yes" : "no", $lang)}</button>
            {/each}
          </div>
        {:else if f.t === "size" || f.t === "vol"}
          {@const units = UNITS[f.t]}
          <div class="unit">
            <input aria-labelledby={"al-" + k} inputmode="decimal" value={sizeOf(k, units).n || ""} oninput={e => setSize(k, units, e.currentTarget.value)} />
            <select aria-label={fieldName(f, $lang)} value={sizeOf(k, units).u} onchange={e => setSize(k, units, undefined, e.currentTarget.value)}>
              {#each units as u}<option value={u}>{u}</option>{/each}
            </select>
          </div>
        {:else if f.t === "num"}
          <input aria-labelledby={"al-" + k} inputmode="numeric" value={(attrs[k] as number) || ""} oninput={e => (attrs[k] = Number(e.currentTarget.value) || 0)} />
        {/if}
      </div>
    {/each}
    </div>
    {#if hidden}<button type="button" class="link more" onclick={() => (all = true)}>＋ {fill($t("attrMore"), hidden)}</button>{/if}
  </div>
{/if}

<style>
  .attrs { border-top: 1px solid var(--line); margin-top: 14px; padding-top: 12px; }
  .attrs h3 { margin: 0 0 4px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 16px 20px; margin-top: 12px; }
  .af { display: grid; gap: 6px; align-content: start; }
  .af.wide { grid-column: 1 / -1; }
  .al { font-weight: 600; }
  .more { margin-top: 14px; }
  .chips { display: flex; flex-wrap: wrap; gap: 8px; }
  .chip { border: 1px solid var(--line); background: var(--bg); color: inherit; border-radius: 999px; padding: 7px 14px; font: inherit; cursor: pointer; }
  .chip[aria-pressed="true"] { background: var(--ink, #222); color: var(--bg, #fff); border-color: transparent; }
  .unit { display: grid; grid-template-columns: minmax(0, 1fr) 90px; gap: 8px; max-width: 320px; }
</style>
