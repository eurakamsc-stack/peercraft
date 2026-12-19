<script lang="ts">
  // Settings > AI assistants: let the seller's own AI app (Claude desktop) add and
  // edit listings in this app. Off by default; see lib/ai-bridge.ts.
  import { t } from "../lib/i18n";
  import { aiBridge } from "../lib/ai-bridge";

  const EXT = "https://github.com/eurakamsc-stack/peercraft/releases/latest/download/peercraft.mcpb";
  const b = aiBridge();
  let info = $state<{ enabled: boolean; token: string; running: boolean } | null>(null);
  let busy = $state(false);
  let copied = $state(false);
  let err = $state("");
  const load = () => b?.info().then(i => (info = i)).catch(e => (err = String(e)));
  load();

  async function toggle() {
    busy = true; err = "";
    try { const ok = await b!.set(!info!.enabled); if (!ok) err = $t("aiPortBusy"); } catch (e: any) { err = e?.message ?? String(e); }
    await load(); busy = false;
  }
  async function renew() { await b!.newToken(); copied = false; await load(); }
  async function copy() { await navigator.clipboard.writeText(info!.token); copied = true; }
</script>

<section class="panel">
  <h2>{$t("aiTitle")}</h2>
  <p class="muted">{$t("aiNote")}</p>
  {#if !b}
    <p class="muted small">{$t("connDesktopOnly")}</p>
  {:else if !info}
    <p class="muted">…</p>
  {:else}
    <label class="opt" class:on={info.enabled}>
      <input type="checkbox" checked={info.enabled} disabled={busy} onchange={toggle} />
      <span><b>{$t("aiAllow")}</b><small>{$t("aiAllowP")}</small></span>
    </label>
    {#if info.enabled}
      <ol class="steps">
        <li>{$t("aiStep1")} <a class="btn small" href={EXT} target="_blank" rel="noopener">{$t("aiDownload")}</a></li>
        <li>{$t("aiStep2")}</li>
        <li>{$t("aiStep3")}
          <div class="key"><code>{info.token}</code><button class="btn small" onclick={copy}>{copied ? $t("aiCopied") : $t("aiCopy")}</button></div>
        </li>
        <li>{$t("aiStep4")}</li>
      </ol>
      <p class="muted small">{$t("aiSafe")} <button class="link" onclick={renew}>{$t("aiNewKey")}</button></p>
    {/if}
    {#if err}<p class="err">{err}</p>{/if}
  {/if}
</section>

<style>
  .panel { display: grid; gap: 12px; max-width: 560px; margin-bottom: 34px; }
  h2 { margin: 0; }
  .opt { display: flex; gap: 12px; align-items: flex-start; border: 1px solid var(--line); border-radius: 14px; padding: 14px 16px; cursor: pointer; }
  .opt.on { border-color: var(--ink); box-shadow: inset 0 0 0 1px var(--ink); }
  .opt input { width: auto; margin: 4px 0 0; flex: none; }
  .opt span { display: grid; gap: 2px; }
  .opt small { color: var(--soft); font-size: 14px; font-weight: 400; }
  .steps { margin: 0; padding-left: 1.3em; display: grid; gap: 10px; }
  .key { display: flex; gap: 8px; align-items: center; margin-top: 6px; background: var(--card); border-radius: 10px; padding: 8px 10px; }
  .key code { font-size: 13px; overflow-wrap: anywhere; flex: 1; }
  .link { background: none; border: 0; padding: 0; color: inherit; text-decoration: underline; cursor: pointer; font: inherit; }
</style>
