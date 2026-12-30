<script lang="ts">
  import { SITE as SITE_URL } from "../lib/site";
  // Sold out: buyers leave an e-mail and get one message when the item is back
  // (web/src/restock.js). The seller sees how many people are waiting.
  import { fill, lang, t } from "../lib/i18n";
  let { productId, mine = false }: { productId: string; mine?: boolean } = $props();
  const SITE = SITE_URL;
  let email = $state("");
  let state_ = $state<"" | "busy" | "ok" | "err">("");
  let waiting = $state(0);
  $effect(() => {
    if (!mine) return;
    fetch(`${SITE}/api/restock/count/${encodeURIComponent(productId)}`).then(r => r.json()).then(j => (waiting = j.n || 0)).catch(() => {});
  });
  async function ask(e: Event) {
    e.preventDefault();
    state_ = "busy";
    try {
      const r = await fetch(`${SITE}/api/restock`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ product: productId, email: email.trim(), lang: $lang }) });
      state_ = r.ok ? "ok" : "err";
    } catch { state_ = "err"; }
  }
</script>

{#if mine}
  <p class="rs small">{waiting ? fill($t("rsWaiting"), waiting) : $t("rsNone")}</p>
{:else}
  <form class="rs" onsubmit={ask}>
    <b>{$t("rsTitle")}</b>
    <span class="muted small">{$t("rsHelp")}</span>
    {#if state_ === "ok"}<p class="ok">✓ {$t("rsOk")}</p>
    {:else}
      <div class="row"><input type="email" required maxlength="200" bind:value={email} placeholder={$t("rsPh")} aria-label={$t("rsPh")} />
        <button class="ghost" type="submit" disabled={state_ === "busy"}>{$t("rsBtn")}</button></div>
      {#if state_ === "err"}<p class="err small">{$t("rsErr")}</p>{/if}
    {/if}
  </form>
{/if}

<style>
  .rs { border: 1px solid var(--line); border-radius: 14px; padding: 12px 14px; display: grid; gap: 6px; margin: 8px 0; }
  .row { display: flex; gap: 8px; flex-wrap: wrap; }
  .row input { flex: 1; min-width: 160px; }
  .ok { color: var(--ok); font-weight: 600; margin: 0; }
</style>
