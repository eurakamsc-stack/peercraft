<script lang="ts">
  import { SITE as SITE_URL } from "../lib/site";
  // Settings > Order e-mails: the seller gets an e-mail when someone orders on
  // peer-craft.com (web/src/mail.js). The address is confirmed by a link.
  import { b64, sameHash, type Api, type Item, type Store } from "../lib/api";
  import { fill, lang, t } from "../lib/i18n";
  import { moveSecret } from "../lib/movekey";

  let { api }: { api: Api } = $props();
  const SITE = SITE_URL;
  let store: Item<Store> | null = $state(null);
  let info: { enabled: boolean; email: string } | null = $state(null);
  let email = $state("");
  let busy = $state(false);
  let note = $state("");

  async function load() {
    const mine = (await api.allStores()).filter(x => sameHash(x.author, api.me())).sort((a, b) => a.time - b.time);
    store = mine[0] ?? null;
    if (!store) return;
    try { info = await (await fetch(`${SITE}/api/notify/${encodeURIComponent(b64(store.hash))}`, { cache: "no-store" })).json(); } catch { info = null; }
  }
  $effect(() => { load(); });

  async function start() {
    if (!store || !/^\S+@\S+\.\S+$/.test(email.trim())) { note = $t("omBad"); return; }
    busy = true; note = "";
    try {
      const r = await fetch(`${SITE}/api/notify/start`, { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ store: b64(store.hash), secret: moveSecret(), email: email.trim(), lang: $lang }) });
      note = r.ok ? fill($t("omSent"), email.trim()) : r.status === 429 ? $t("omWait") : $t("omFail");
    } catch { note = $t("omFail"); }
    busy = false;
  }
</script>

<div class="panel">
  <h2>{$t("omTitle")}</h2>
  <p class="muted">{$t("omHelp")}</p>
  {#if !store}<p class="muted small">{$t("bkNoShop")}</p>
  {:else if info && !info.enabled}<p class="muted small">{$t("omSoon")}</p>
  {:else if info}
    {#if info.email}<p>✓ {fill($t("omNow"), info.email)}</p>{/if}
    <div class="row">
      <input type="email" bind:value={email} placeholder="you@example.com" aria-label={$t("omTitle")} />
      <button class="btn" disabled={busy} onclick={start}>{info.email ? $t("omChange") : $t("omOn")}</button>
    </div>
    {#if note}<p class="small">{note}</p>{/if}
  {:else}<p class="muted small">…</p>{/if}
</div>

<style>
  .panel { display: grid; gap: 12px; max-width: none; margin-bottom: 28px; }
  .row { display: flex; gap: 8px; flex-wrap: wrap; }
  .row input { flex: 1; min-width: 220px; }
  p { margin: 0; }
</style>
