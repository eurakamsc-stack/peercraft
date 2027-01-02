<script lang="ts">
  import { t } from "../lib/i18n";
  import type { RevSort } from "../lib/shopfaq";
  let { value = $bindable("sug") }: { value: RevSort } = $props();
</script>

<select bind:value aria-label={$t("sortBy")}><option value="sug">{$t("ipSug")}</option><option value="new">{$t("sortNew")}</option><option value="high">{$t("ipHigh")}</option><option value="low">{$t("ipLow")}</option></select>

<style>
  select { border: 0; border-radius: 999px; background-color: var(--card); color: var(--ink); min-height: 42px; padding: 0 18px; font: inherit; font-weight: 600; width: auto; cursor: pointer; margin: 12px 0 18px; }
</style>
