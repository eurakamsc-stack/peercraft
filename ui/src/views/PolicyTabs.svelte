<script lang="ts">
  // Policy settings in tabs (returns, cancellations, privacy, other). Everything is kept in the
  // shop's one "policies" text, each part under its own heading line, so buyers see it on the shop page
  // and no network change is needed.
  import { fill, t } from "../lib/i18n";
  import { EN2 } from "../lib/i18n-mgr";

  let { value = $bindable("") }: { value: string } = $props();
  const KEYS = ["returns", "cancel", "privacy", "other"] as const;
  type K = (typeof KEYS)[number];
  const HEAD: Record<K, string> = { returns: "Returns and exchanges", cancel: "Cancellations", privacy: "Privacy", other: "Other terms" };

  function parse(text: string): Record<K, string> {
    const out: Record<K, string> = { returns: "", cancel: "", privacy: "", other: "" };
    let cur: K = "other";
    for (const line of (text ?? "").split("\n")) {
      const k = KEYS.find(k => line.trim().replace(/:$/, "").toLowerCase() === HEAD[k].toLowerCase());
      if (k) { cur = k; continue; }
      out[cur] += (out[cur] ? "\n" : "") + line;
    }
    for (const k of KEYS) out[k] = out[k].trim();
    return out;
  }
  const join = (p: Record<K, string>) => {
    const filled = KEYS.filter(k => p[k].trim());
    if (filled.length === 1 && filled[0] === "other") return p.other.trim();
    return filled.map(k => `${HEAD[k]}:\n${p[k].trim()}`).join("\n\n");
  };

  // svelte-ignore state_referenced_locally
  let parts = $state(parse(value));
  // svelte-ignore state_referenced_locally
  let tab = $state<K>(KEYS.find(k => parts[k]) ?? "returns");
  $effect(() => { const v = join(parts); if (v !== value) value = v; });

  // Quick start for returns, like a form: accept returns / exchanges, days, who pays return shipping.
  let q = $state({ ret: true, exch: true, days: "30", buyerPays: true });
  // The written policy is for buyers, so it is always in English (like the headings).
  function quick() {
    const lines: string[] = [];
    if (!q.ret && !q.exch) lines.push(EN2.polNoReturns);
    else {
      lines.push(fill(EN2.polAccept, [q.ret && EN2.polReturnsW, q.exch && EN2.polExchW].filter(Boolean).join(" & "), q.days));
      lines.push(q.buyerPays ? EN2.polBuyerPays : EN2.polSellerPays);
      lines.push(EN2.polCondition);
    }
    parts.returns = lines.join(" ");
  }
  const LABEL: Record<K, string> = { returns: "polReturns", cancel: "polCancel", privacy: "polPrivacy", other: "polOther" };
  const HELP: Record<K, string> = { returns: "polReturnsH", cancel: "polCancelH", privacy: "polPrivacyH", other: "polOtherH" };
</script>

<div class="tabs" role="tablist">
  {#each KEYS as k}<button role="tab" aria-selected={tab === k} class:on={tab === k} onclick={() => (tab = k)}>{$t(LABEL[k] as any)}{#if parts[k]}<span class="dot" aria-hidden="true"></span>{/if}</button>{/each}
</div>
<h2 class="h">{$t(LABEL[tab] as any)}</h2>
<p class="muted">{$t(HELP[tab] as any)}</p>
{#if tab === "returns"}
  <div class="quick">
    <label class="check"><input type="checkbox" bind:checked={q.ret} /> {$t("polReturnsW")}</label>
    <label class="check"><input type="checkbox" bind:checked={q.exch} /> {$t("polExchW")}</label>
    <label class="inl">{$t("polDays")}<select bind:value={q.days}>{#each ["7", "14", "21", "30", "45", "60", "90"] as d}<option value={d}>{d}</option>{/each}</select></label>
    <label class="check"><input type="checkbox" bind:checked={q.buyerPays} /> {$t("polBuyerPaysL")}</label>
    <button class="ghost" onclick={quick}>{parts.returns ? $t("polReplace") : $t("polWrite")}</button>
  </div>
{/if}
{#if !parts[tab]}
  <div class="emptyp">{$t("polEmpty")}</div>
{/if}
<textarea bind:value={parts[tab]} rows="9" maxlength="1200" aria-label={$t(LABEL[tab] as any)} placeholder={$t("policiesPh")}></textarea>
<p class="muted small">{$t("polShown")}</p>

<style>
  .tabs { display: flex; gap: 22px; border-bottom: 1px solid var(--line); flex-wrap: wrap; }
  .tabs button { all: unset; cursor: pointer; padding: 10px 2px; font-weight: 600; color: var(--soft); border-bottom: 3px solid transparent; display: inline-flex; gap: 6px; align-items: center; }
  .tabs button.on { color: var(--ink); border-color: var(--ink); }
  .tabs button:focus-visible { outline: 3px solid var(--blue); }
  .dot { width: 7px; height: 7px; border-radius: 50%; background: var(--ok); }
  .h { margin: 18px 0 0; }
  .quick { display: flex; gap: 10px 18px; flex-wrap: wrap; align-items: center; border: 1px solid var(--line); border-radius: 12px; padding: 12px 14px; }
  .check { display: inline-flex; gap: 6px; align-items: center; font-weight: 600; }
  .check input { width: auto; }
  .inl { display: inline-flex; gap: 6px; align-items: center; font-weight: 600; }
  .inl select { width: auto; }
  .emptyp { border: 1px dashed var(--line); border-radius: 12px; padding: 14px; color: var(--soft); }
  textarea { width: 100%; }
</style>
