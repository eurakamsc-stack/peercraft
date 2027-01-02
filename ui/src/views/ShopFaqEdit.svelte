<script lang="ts">
  // Shop settings > Policies: questions and answers buyers see on the shop page and the listings.
  import { t } from "../lib/i18n";
  import { FAQ_A, FAQ_Q, MAX_FAQ, type Faq } from "../lib/shopfaq";
  let { list = $bindable([]) }: { list: Faq[] } = $props();
</script>

<h2 class="h">{$t("ipFaq")}</h2>
<p class="muted small">{$t("ipFaqH")}</p>
{#each list as x, i}
  <div class="qa">
    <label>{$t("ipQ")}<input bind:value={x.q} maxlength={FAQ_Q} /></label>
    <label>{$t("ipA")}<textarea bind:value={x.a} rows="2" maxlength={FAQ_A}></textarea></label>
    <button class="link danger" onclick={() => list.splice(i, 1)}>{$t("remove")}</button>
  </div>
{/each}
{#if list.length < MAX_FAQ}<button class="ghost add" onclick={() => list.push({ q: "", a: "" })}>+ {$t("ipAddQ")}</button>{/if}

<style>
  .h { margin: 26px 0 4px; } .qa { border: 1px solid var(--line); border-radius: 12px; padding: 14px; margin: 12px 0; display: grid; gap: 10px; }
  .qa .link { justify-self: start; } textarea { width: 100%; } .add { margin-top: 8px; }
</style>
