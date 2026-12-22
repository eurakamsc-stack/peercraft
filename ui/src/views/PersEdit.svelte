<script lang="ts">
  // Seller side of one personalization box: the question, and how the buyer answers it
  // (writes it, sends a photo, or picks a letter / a month / one of the seller's own choices). See lib/pers.ts.
  import { untrack } from "svelte";
  import { t } from "../lib/i18n";
  import { buildPers, parsePers, PERS_MAX, type PersKind } from "../lib/pers";
  let { value = $bindable(""), price = $bindable(""), cur = "", label, placeholder = "" }: { value: string; /** Extra price, asked only when `cur` is given. */ price?: string; cur?: string; label: string; placeholder?: string } = $props();
  let text = $state(""), kind = $state<PersKind>("text"), list = $state("");
  let last: string | null = null;
  // Another listing was opened (or a draft loaded): read its question again.
  $effect(() => {
    const v = value;
    if (v !== last) untrack(() => { const r = parsePers(v); text = r.text; kind = r.kind; list = r.list.join(", "); last = v; });
  });
  function save() { last = value = buildPers(text, kind, list); }
  let left = $derived(PERS_MAX - 3 - (kind === "list" ? list.length : kind === "text" ? -3 : 6));
</script>

<div class="pe">
  <label>{label}<input bind:value={text} oninput={save} maxlength={Math.max(20, left)} {placeholder} /></label>
  <label>{$t("persHow")}<select bind:value={kind} onchange={save}>
    <option value="text">{$t("persKText")}</option><option value="letter">{$t("persKLetter")}</option>
    <option value="month">{$t("persKMonth")}</option><option value="list">{$t("persKList")}</option>
    <option value="file">{$t("persKFile")}</option></select></label>
  {#if kind === "list"}
    <label class="wide">{$t("persList")}<input bind:value={list} oninput={save} maxlength={Math.max(20, PERS_MAX - 3 - text.length)} placeholder={$t("persListPh")} /></label>
  {/if}
  {#if cur && text.trim()}<label>{$t("persPrice")} ({cur})<input bind:value={price} inputmode="decimal" placeholder={$t("persPricePh")} /></label>{/if}
</div>

<style>
  .pe { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); gap: 10px 14px; align-items: end; width: 100%; }
  .pe input, .pe select { width: 100%; min-width: 0; }
  .wide { grid-column: 1 / -1; }
  @media (max-width: 640px) { .pe { grid-template-columns: minmax(0, 1fr); } }
</style>
