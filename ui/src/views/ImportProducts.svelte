<script lang="ts">
  import type { ActionHash } from "@holochain/client";
  import { CATEGORIES, type Api } from "../lib/api";
  import { imageToDataUrl } from "../lib/files";
  import { t } from "../lib/i18n";
  import { detectColumns, parseCsv, toDrafts, toHot, type Draft, type Field } from "../lib/importer";

  let { api, storeHash, done }: { api: Api; storeHash: ActionHash; done: () => void } = $props();

  let header: string[] = $state([]);
  let rows: string[][] = $state([]);
  let cols = $state({} as Record<Field, number>);
  let drafts: Draft[] = $state([]);
  let rate = $state("");
  let busy = $state(false);
  let progress = $state(0);
  let msg = $state("");
  let report = $state("");

  const FIELDS: Field[] = ["title", "description", "price", "currency", "image", "tags"];

  async function onFile(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (!f) return;
    msg = ""; report = "";
    const all = parseCsv(await f.text());
    if (all.length < 2) { msg = $t("impEmpty"); return; }
    header = all[0];
    rows = all;
    cols = detectColumns(header);
    rebuild();
  }

  function rebuild() {
    drafts = toDrafts(rows, cols);
  }

  let currency = $derived(drafts[0]?.currency ?? "USD");
  let rateNum = $derived(Number(rate.replace(",", ".")));
  let chosen = $derived(drafts.filter(d => d.include && toHot(d.price, rateNum)));

  /** Try to bring the listing photo along; some shops' image servers refuse, then we skip it. */
  async function cover(url: string) {
    if (!url) return "";
    try {
      const res = await fetch(url);
      if (!res.ok) return "";
      const blob = await res.blob();
      return await imageToDataUrl(new File([blob], "cover", { type: blob.type }));
    } catch { return ""; }
  }

  async function run() {
    busy = true; progress = 0; msg = "";
    let ok = 0, noImage = 0;
    for (const d of chosen) {
      try {
        const img = await cover(d.image);
        if (d.image && !img) noImage++;
        await api.createProduct({
          store_hash: storeHash, title: d.title, description: d.description,
          price_hot: toHot(d.price, rateNum), category: d.category, cover_image: img,
        });
        ok++;
      } catch (e: any) { msg = e?.message ?? String(e); }
      progress++;
    }
    busy = false;
    report = $t("impDone").replace("{n}", String(ok)) + (noImage ? " " + $t("impNoImg").replace("{n}", String(noImage)) : "");
    done();
  }
</script>

<div class="imp">
  <h2>{$t("impTitle")}</h2>
  <p class="muted">{$t("impHelp")}</p>
  <label>{$t("impFile")}<input type="file" accept=".csv,.tsv,.txt,text/csv" onchange={onFile} /></label>

  {#if drafts.length}
    <details>
      <summary>{$t("impColumns")}</summary>
      <div class="map">
        {#each FIELDS as f}
          <label>{$t(("col_" + f) as any)}
            <select bind:value={cols[f]} onchange={rebuild}>
              <option value={-1}>—</option>
              {#each header as h, i}<option value={i}>{h}</option>{/each}
            </select>
          </label>
        {/each}
      </div>
    </details>

    <label class="rate">1 {currency} = <input bind:value={rate} inputmode="decimal" placeholder="?" /> HOT</label>
    <p class="small muted">{$t("impRate")}</p>

    <div class="scroll"><table>
      <thead><tr><th></th><th>{$t("title")}</th><th>{$t("category")}</th><th>{currency}</th><th>HOT</th></tr></thead>
      <tbody>
        {#each drafts as d}
          <tr class:off={!d.include}>
            <td><input type="checkbox" bind:checked={d.include} aria-label={d.title} /></td>
            <td>{d.title}</td>
            <td><select bind:value={d.category}>{#each CATEGORIES as c}<option value={c}>{$t(c)}</option>{/each}</select></td>
            <td>{Number.isFinite(d.price) ? d.price : "?"}</td>
            <td>{toHot(d.price, rateNum) || "—"}</td>
          </tr>
        {/each}
      </tbody>
    </table></div>

    <button class="btn" onclick={run} disabled={busy || !chosen.length}>
      {busy ? `${progress} / ${chosen.length}` : $t("impGo").replace("{n}", String(chosen.length))}
    </button>
  {/if}
  {#if report}<p class="ok">{report}</p>{/if}
  {#if msg}<p class="err">{msg}</p>{/if}
</div>

<style>
  .imp { display: grid; gap: 12px; border: 1px solid var(--line); border-radius: 18px; padding: 22px; margin-top: 28px; }
  .map { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 10px; margin-top: 10px; }
  .rate { display: flex; align-items: center; gap: 8px; font-weight: 600; }
  .rate input { width: 120px; }
  .scroll { overflow-x: auto; max-height: 420px; overflow-y: auto; }
  table { width: 100%; border-collapse: collapse; }
  th, td { text-align: left; padding: 6px 8px; border-bottom: 1px solid var(--line); }
  tr.off { opacity: .45; }
  td select { padding: 4px 6px; }
  .ok { color: #2f7d5b; font-weight: 600; }
</style>
