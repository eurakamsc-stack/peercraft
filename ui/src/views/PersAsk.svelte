<script lang="ts">
  // Buyer side of the personalization boxes: write, pick from a list, or send a photo.
  // A box with a price adds it to the item once it is filled in.
  import type { Product } from "../lib/api";
  import { boxesOf } from "../lib/api";
  import { ANSWER_MAX, ORDER_FILE_MAX, type BuyerFile } from "../lib/orderdetails";
  import { parsePers, persChoices } from "../lib/pers";
  import { showPrice } from "../lib/fx";
  import { fill, lang, t } from "../lib/i18n";
  let { product, cur, answers = $bindable([]), files = $bindable([]) }: { product: Product; cur: string; answers: string[]; files: BuyerFile[] } = $props();
  let boxes = $derived(boxesOf(product));
  let tooBig = $state(-1);
  async function pick(i: number, e: Event) {
    const input = e.currentTarget as HTMLInputElement, f = input.files?.[0];
    input.value = "";
    if (!f) return;
    if (f.size > ORDER_FILE_MAX || !f.size) { tooBig = i; return; }
    tooBig = -1;
    const data = new Uint8Array(await f.arrayBuffer());
    files = [...files.filter(x => x.box !== i), { box: i, name: f.name.slice(0, 200), mime: f.type, data }];
  }
</script>

{#each boxes as f, i (i)}
  {@const q = parsePers(f.prompt)}
  {@const picks = persChoices(f.prompt, $lang)}
  {@const sent = files.find(x => x.box === i)}
  <label class="field"><span class="q"><b>{q.text || $t("persTitle")}</b>{#if !f.required}{" "}<span class="muted small">({$t("optional")})</span>{/if}{#if Number(f.price)}{" "}<span class="fee">+{$showPrice(f.price!, cur)}</span>{/if}</span>
    {#if q.kind === "file"}
      <span class="muted small">{$t("persFileHelp")}</span>
      {#if !sent}<input type="file" accept="image/*,application/pdf" onchange={e => pick(i, e)} />{/if}
    {:else if picks}
      <select bind:value={answers[i]}><option value={undefined}>{$t("choose")}</option>{#each picks as c}<option value={c.value}>{c.label}</option>{/each}</select>
    {:else}
      <textarea rows="2" bind:value={answers[i]} maxlength={ANSWER_MAX}></textarea>
      {#if (answers[i]?.length ?? 0) > ANSWER_MAX - 100}<span class="muted small">{answers[i].length} / {ANSWER_MAX}</span>{/if}
    {/if}</label>
  {#if sent}<p class="sent">✓ {sent.name} <button type="button" class="link" onclick={() => (files = files.filter(x => x !== sent))}>{$t("remove")}</button></p>{/if}
  {#if tooBig === i}<p class="err">{fill($t("persFileBig"), 3)}</p>{/if}
{/each}

<style>
  .field { display: grid; gap: 6px; font-weight: 600; }
  .field select, .field textarea, .field input { width: 100%; font-weight: 400; }
  .field span { font-weight: 400; }
  .q b { font-weight: 600; }
  .fee { color: var(--ok); }
  .sent { margin: -4px 0 0; overflow-wrap: anywhere; }
</style>
