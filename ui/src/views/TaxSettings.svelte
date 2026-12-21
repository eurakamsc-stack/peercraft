<script lang="ts">
  // Settings > Payments: where the shop is registered, and its tax numbers when it charges tax.
  // Saved with the shop look on the site (look.tax / taxc / taxp / taxids), so no app-data change.
  import { t } from "../lib/i18n";
  import { TAX_EU, taxFields, type TaxInfo } from "../lib/tax";
  let { value = $bindable() }: { value: TaxInfo } = $props();
  const COUNTRIES = ["CA", "US", "GB", ...TAX_EU, "AU", "NZ", "TR", "XX"];
  const PROV = ["AB", "BC", "MB", "NB", "NL", "NS", "NT", "NU", "ON", "PE", "QC", "SK", "YT"];
  const cname = (c: string) => { if (c === "XX") return $t("taxOther"); try { return new Intl.DisplayNames([navigator.language], { type: "region" }).of(c) ?? c; } catch { return c; } };
  const fields = $derived(taxFields(value.c, value.p));
</script>

<div class="tx">
  <b>{$t("taxTitle")}</b>
  <label>{$t("taxCountry")}
    <select bind:value={value.c}>
      <option value="">{$t("taxPick")}</option>
      {#each COUNTRIES as c}<option value={c}>{cname(c)}</option>{/each}
    </select>
  </label>
  {#if value.c === "CA"}
    <label>{$t("taxProv")}
      <select bind:value={value.p}><option value=""></option>{#each PROV as p}<option value={p}>{p}</option>{/each}</select>
    </label>
  {/if}
  {#if value.c}
    <p class="muted small">{$t(("taxRule_" + (value.c === "CA" || value.c === "US" || value.c === "GB" || value.c === "AU" || value.c === "TR" ? value.c : TAX_EU.includes(value.c) ? "EU" : "XX")) as any)}</p>
    <label class="inl"><input type="checkbox" bind:checked={value.tax} /> {$t("taxOn")}</label>
    {#if value.tax}
      {#each fields as f}
        <label>{$t(f.label as any)} <span class="req">*</span>
          <input bind:value={value.ids[f.k]} placeholder={f.ph} maxlength="40" spellcheck="false" />
        </label>
      {/each}
      <details class="small"><summary>{$t("taxHow")}</summary>
        <ol><li>{$t("taxS2")}</li><li>{$t("taxS3")}</li></ol>
        <p class="muted">{$t("taxFee")}</p>
      </details>
    {/if}
  {/if}
</div>

<style>
  .tx { border: 1.5px solid var(--line, #ddd); border-radius: 12px; padding: 12px 14px; display: flex; flex-direction: column; gap: 8px; margin: 4px 0 10px; }
  .tx p { margin: 0; }
  .req { color: #b3261e; }
</style>
