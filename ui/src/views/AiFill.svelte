<script lang="ts" module>
  export type AiResult = {
    kind: "physical" | "digital"; category: string; price: string; price_hint: string; shipping_price: string;
    stock: string; processing_days: string; ships_to: string[]; options: { name: string; values: string[] }[];
    personalization: string; title: string; description: string; tags: string[];
  };
</script>

<script lang="ts">
  // "Fill from photo": the seller writes what they know, peer-craft.com asks Claude
  // (web/src/ai.js) to write the title, description and tags from those notes and
  // the listing's photos. Materials and sizes come only from the notes.
  import { fill, lang, t } from "../lib/i18n";

  let { storeId, photos, currency = "", apply }: {
    storeId: string; photos: string[]; currency?: string;
    apply: (r: AiResult) => void;
  } = $props();
  let hint = $state("");

  const SITE = "https://peer-craft.com";
  let open = $state(false);
  let facts = $state("");
  let busy = $state(false);
  let err = $state("");
  let questions: string[] = $state([]);
  let status: { enabled: boolean; used: number; limit: number } | null = $state(null);

  async function loadStatus() {
    try { status = await (await fetch(`${SITE}/api/ai/status?store=${encodeURIComponent(storeId)}`, { cache: "no-store" })).json(); }
    catch { status = null; }
  }
  $effect(() => { if (open && storeId) loadStatus(); });

  // Photos are sent smaller (max 1024 px, JPEG): enough for writing, quick to send.
  async function shrink(src: string): Promise<string> {
    const img = new Image();
    img.src = src;
    await img.decode();
    const k = Math.min(1, 1024 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.85);
  }

  const ERR: Record<string, string> = { off: "aiFillOff", "members only": "aiFillMembers", "shop limit": "aiFillLimit", busy: "aiFillBusy", refused: "aiFillRefused" };
  async function run() {
    err = ""; questions = []; hint = "";
    if (!photos.length) { err = $t("aiFillNeedPhoto"); return; }
    if (facts.trim().length < 3) { err = $t("aiFillNeedFacts"); return; }
    busy = true;
    try {
      const small = await Promise.all(photos.slice(0, 3).map(shrink));
      const r = await fetch(`${SITE}/api/ai/listing`, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ store: storeId, facts, photos: small, lang: $lang, currency }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { err = $t((ERR[j.error] ?? "aiFillFailed") as any); return; }
      apply(j as AiResult);
      hint = j.price_hint ?? "";
      questions = j.questions ?? [];
      if (status) status = { ...status, used: j.used ?? status.used };
    } catch { err = $t("aiFillFailed"); }
    finally { busy = false; }
  }
</script>

<div class="aif">
  {#if !open}
    <button class="ghost" onclick={() => (open = true)}>✨ {$t("aiFillBtn")}</button>
  {:else}
    <b>✨ {$t("aiFillBtn")}</b>
    <p class="muted small">{$t("aiFillHelp")}</p>
    {#if status && !status.enabled}<p class="muted small">{$t("aiFillOff")}</p>{/if}
    <textarea bind:value={facts} rows="3" maxlength="3000" placeholder={$t("aiFillPh")}></textarea>
    <div class="row">
      <button class="btn" onclick={run} disabled={busy || (status !== null && !status.enabled)}>{busy ? $t("aiFillBusyNow") : $t("aiFillGo")}</button>
      <button class="ghost" onclick={() => (open = false)}>{$t("cancel")}</button>
      {#if status?.enabled}<span class="muted small">{fill($t("aiFillUsed"), status.used, status.limit)}</span>{/if}
    </div>
    {#if err}<p class="err small">{err}</p>{/if}
    {#if questions.length || hint}<p class="ok small">✓ {$t("aiFillDone")}</p>{/if}
    {#if hint}<p class="hint small"><b>{$t("aiFillPriceIdea")}</b> {hint}</p>{/if}
    {#if questions.length}
      <div class="qs"><b class="small">{$t("aiFillQuestions")}</b><ul>{#each questions as q}<li>{q}</li>{/each}</ul></div>
    {/if}
  {/if}
</div>

<style>
  .aif { border: 1px dashed var(--line); border-radius: 12px; padding: 12px 14px; margin-bottom: 12px; display: grid; gap: 8px; }
  .aif textarea { width: 100%; }
  .row { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
  .err { color: #b91c1c; margin: 0; }
  .ok { color: #167a3a; }
  .hint { background: color-mix(in srgb, #3b82f6 10%, transparent); border-radius: 10px; padding: 8px 12px; }
  .qs { background: color-mix(in srgb, #f59e0b 12%, transparent); border-radius: 10px; padding: 8px 12px; }
  .qs ul { margin: 4px 0 0; padding-left: 18px; }
  p { margin: 0; }
</style>
