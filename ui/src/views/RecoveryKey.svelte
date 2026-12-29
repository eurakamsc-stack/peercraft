<script lang="ts">
  import type { Api } from "../lib/api";
  import { newKey, saveVault, startVault, stopVault, vaultAt, vaultError, vaultKey, vaultLeftOut, vaultMedia } from "../lib/vault";
  import { fill, t } from "../lib/i18n";

  // Settings > Back up your shop, at the top: the recovery key and the automatic copy (lib/vault.ts).
  // Off: one button makes a key. Then the key is shown with Copy / Save / Print, and the seller types its
  // last 4 characters to show they kept it; only then copies start.
  let { api }: { api: Api } = $props();
  let key = $state(vaultKey());
  let fresh = $state(""), tail = $state(""), shown = $state(false), copied = $state(false);
  let busy = $state(false), msg = $state(""), note = $state("");
  let at = $state(vaultAt()), err = $state(vaultError()), left = $state(vaultLeftOut()), media = $state(vaultMedia());
  const refresh = () => { key = vaultKey(); at = vaultAt(); err = vaultError(); left = vaultLeftOut(); media = vaultMedia(); };

  async function make() { fresh = await newKey(); tail = ""; msg = ""; }
  async function copy(k: string) { try { await navigator.clipboard.writeText(k); copied = true; setTimeout(() => (copied = false), 2000); } catch {} }
  function saveFile(k: string) {
    const text = `PeerCraft\n\n${$t("rkShowTitle")}: ${k}\n\n${$t("rkShowHelp")}\n\nhttps://peer-craft.com\n`;
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    const a = document.createElement("a");
    a.href = url; a.download = "PeerCraft-recovery-key.txt";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  // Printed from a hidden frame inside this page (as packing slips are, lib/slip.ts): the desktop
  // app opens no new windows. Text nodes only; the frame is removed after printing.
  function print(k: string) {
    const f = document.createElement("iframe");
    f.setAttribute("aria-hidden", "true");
    f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
    document.body.append(f);
    const w = f.contentWindow, d = w?.document;
    if (!w || !d) { f.remove(); return; }
    d.title = "PeerCraft";
    const h = d.createElement("h2"); h.textContent = "PeerCraft · " + $t("rkShowTitle");
    const p = d.createElement("p"); p.textContent = k; p.style.cssText = "font: 700 22px monospace; letter-spacing: 1px";
    const s = d.createElement("p"); s.textContent = $t("rkShowHelp");
    d.body.style.cssText = "font: 15px/1.5 system-ui, sans-serif; margin: 32px; color: #111";
    d.body.append(h, p, s);
    let gone = false;
    const away = () => { if (!gone) { gone = true; f.remove(); } };
    w.addEventListener("afterprint", () => setTimeout(away, 500));
    // Where "afterprint" never comes, the key still doesn't stay in the page for long.
    setTimeout(away, 10 * 60_000);
    setTimeout(() => { w.focus(); w.print(); }, 100);
  }
  async function turnOn() {
    if (tail.trim().toUpperCase() !== fresh.slice(-4)) { msg = $t("rkConfirmBad"); return; }
    busy = true; msg = "";
    try {
      const r = await startVault(api, fresh);
      fresh = ""; refresh();
      note = r === "ok" ? $t("rkSent") : "";
    } finally { busy = false; }
  }
  async function now() {
    busy = true; note = "";
    try {
      const r = await saveVault(api, true);
      refresh();
      note = r === "ok" ? $t("rkSent") : r === "same" ? $t("rkSame") : "";
    } finally { busy = false; }
  }
  async function stop() {
    if (!confirm($t("rkStopAsk"))) return;
    busy = true;
    try { if (await stopVault()) { refresh(); shown = false; note = ""; } else msg = $t("rkStopFail"); }
    finally { busy = false; }
  }
  const when = (ms: number) => new Date(ms).toLocaleString();
</script>

<div class="box rk">
  <b>{$t("rkTitle")}</b>
  {#if key}
    <p class="okm">✓ {$t("rkOn")} {at ? fill($t("rkLast"), when(at)) : $t("rkNotYet")}</p>
    {#if err}<p class="err small">{$t("rkFailed")}</p>{/if}
    {#if left.length}<p class="muted small">{fill($t("rkLeftOut"), left.join(", "))}</p>{/if}
    {#if media}<p class="warn small">⚠ {$t(media === "first" ? "rkPhotosFirst" : "rkPhotosNone")}</p>{/if}
    {#if shown}
      <p class="key">{key}</p>
      <div class="row">
        <button class="ghost" onclick={() => copy(key!)}>{copied ? $t("rkCopied") : $t("rkCopy")}</button>
        <button class="ghost" onclick={() => saveFile(key!)}>{$t("rkSaveFile")}</button>
        <button class="ghost" onclick={() => print(key!)}>{$t("rkPrint")}</button>
        <button class="link" onclick={() => (shown = false)}>{$t("rkHide")}</button>
      </div>
    {/if}
    <div class="row">
      <button class="btn" onclick={now} disabled={busy}>{busy ? "…" : $t("rkNow")}</button>
      {#if !shown}<button class="link" onclick={() => (shown = true)}>{$t("rkShowAgain")}</button>{/if}
      <button class="link" onclick={stop} disabled={busy}>{$t("rkStop")}</button>
    </div>
  {:else if fresh}
    <p><b>{$t("rkShowTitle")}</b></p>
    <p class="key">{fresh}</p>
    <div class="row">
      <button class="ghost" onclick={() => copy(fresh)}>{copied ? $t("rkCopied") : $t("rkCopy")}</button>
      <button class="ghost" onclick={() => saveFile(fresh)}>{$t("rkSaveFile")}</button>
      <button class="ghost" onclick={() => print(fresh)}>{$t("rkPrint")}</button>
    </div>
    <p class="muted small">{$t("rkShowHelp")}</p>
    <label class="small">{$t("rkConfirm")}
      <input class="tail" maxlength="4" bind:value={tail} onkeydown={e => e.key === "Enter" && turnOn()} /></label>
    <div class="row"><button class="btn" onclick={turnOn} disabled={busy || tail.trim().length < 4}>{busy ? "…" : $t("rkTurnOn")}</button></div>
  {:else}
    <p class="muted">{$t("rkOffHelp")}</p>
    <div class="row"><button class="btn" onclick={make}>{$t("rkMake")}</button></div>
  {/if}
  {#if note}<p class="okm small">✓ {note}</p>{/if}
  {#if msg}<p class="err small">{msg}</p>{/if}
</div>

<style>
  .rk { display: grid; gap: 10px; border: 2px solid var(--accent, #ff5b1f); border-radius: 14px; padding: 16px; }
  .key { font: 700 20px/1.4 ui-monospace, Menlo, Consolas, monospace; letter-spacing: 1px; margin: 0; word-break: break-all; user-select: all; }
  .row { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; }
  .tail { width: 6em; margin-left: 8px; font-family: ui-monospace, monospace; text-transform: uppercase; }
  .link { background: none; border: 0; padding: 0; text-decoration: underline; color: inherit; cursor: pointer; font: inherit; font-size: 14px; }
  .okm { color: var(--ok); font-weight: 600; margin: 0; }
  .small { font-size: 13px; margin: 0; }
  .warn { color: var(--bad, #b91c1c); font-weight: 600; }
</style>
