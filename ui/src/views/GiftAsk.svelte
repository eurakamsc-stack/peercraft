<script lang="ts">
  // "This is a gift" and its message, under the delivery address.
  import { t } from "../lib/i18n";
  let { gift = $bindable(), message = $bindable() }: { gift: boolean; message: string } = $props();
</script>

<label class="g"><input type="checkbox" bind:checked={gift} /> 🎁 {$t("giftQ")}</label>
{#if gift}<label>{$t("giftPh")}<textarea rows="2" bind:value={message} maxlength="300"></textarea></label>{/if}

<style>
  .g { display: flex; gap: 8px; align-items: center; }
  .g input { width: auto; margin: 0; }
</style>
