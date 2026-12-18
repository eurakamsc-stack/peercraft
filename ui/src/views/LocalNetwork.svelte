<script lang="ts">
  // How this app finds other PeerCraft apps: over the internet (normal), or on the
  // local network (same Wi-Fi/LAN) without internet. Saved by the desktop shell, which
  // restarts the app to apply it.
  import { t } from "../lib/i18n";

  type Info = { mode: "internet" | "host" | "join"; host?: string; addresses: string[]; port: number; canHost: boolean };
  const bridge = (window as any).__PEERCRAFT_NET__ as { get: () => Promise<Info>; set: (n: { mode: string; host?: string }) => Promise<void> } | undefined;

  let info = $state<Info | null>(null);
  let mode = $state<Info["mode"]>("internet");
  let host = $state("");
  let busy = $state(false);
  let err = $state("");
  if (bridge) bridge.get().then(i => { info = i; mode = i.mode; host = i.host ?? ""; }).catch(e => (err = String(e)));

  const hostOk = (h: string) => /^[A-Za-z0-9.\-]{1,253}$/.test(h.trim());
  let changed = $derived(!!info && (mode !== info.mode || (mode === "join" && host.trim() !== (info.host ?? ""))));
  async function save() {
    busy = true; err = "";
    try { await bridge!.set({ mode, host: host.trim() }); } catch (e: any) { err = e?.message ?? String(e); busy = false; }
  }
</script>

<section class="panel">
  <h2>{$t("connTitle")}</h2>
  <p class="muted">{$t("connNote")}</p>
  {#if !bridge}
    <p class="muted small">{$t("connDesktopOnly")}</p>
  {:else if !info}
    <p class="muted">…</p>
  {:else}
    <label class="opt" class:on={mode === "internet"}>
      <input type="radio" bind:group={mode} value="internet" />
      <span><b>{$t("connInternet")}</b><small>{$t("connInternetP")}</small></span>
    </label>
    <label class="opt" class:on={mode === "host"} class:off={!info.canHost}>
      <input type="radio" bind:group={mode} value="host" disabled={!info.canHost} />
      <span><b>{$t("connHost")}</b><small>{info.canHost ? $t("connHostP") : $t("connHostNo")}</small></span>
    </label>
    {#if mode === "host" && info.canHost}
      <div class="code">
        <p>{$t("connYourCode")}</p>
        {#each info.addresses as a}<code>{a}</code>{:else}<span class="muted">{$t("connNoLan")}</span>{/each}
        <p class="muted small">{$t("connFirewall")}</p>
      </div>
    {/if}
    <label class="opt" class:on={mode === "join"}>
      <input type="radio" bind:group={mode} value="join" />
      <span><b>{$t("connJoin")}</b><small>{$t("connJoinP")}</small></span>
    </label>
    {#if mode === "join"}
      <label>{$t("connCode")}<input bind:value={host} placeholder="192.168.1.20" spellcheck="false" inputmode="decimal" /></label>
    {/if}
    <p class="muted small">{$t("connSync")}</p>
    <div class="row">
      <button class="btn" onclick={save} disabled={busy || !changed || (mode === "join" && !hostOk(host))}>{busy ? $t("saving") : $t("connSave")}</button>
    </div>
    {#if err}<p class="err">{err}</p>{/if}
  {/if}
</section>

<style>
  .panel { display: grid; gap: 12px; max-width: 560px; margin-bottom: 34px; }
  h2 { margin: 0; }
  .opt { display: flex; gap: 12px; align-items: flex-start; border: 1px solid var(--line); border-radius: 14px; padding: 14px 16px; cursor: pointer; }
  .opt.on { border-color: var(--ink); box-shadow: inset 0 0 0 1px var(--ink); }
  .opt.off { opacity: .55; cursor: default; }
  .opt input { width: auto; margin: 4px 0 0; flex: none; }
  .opt span { display: grid; gap: 2px; }
  .opt small { color: var(--soft); font-size: 14px; font-weight: 400; }
  .code { background: var(--card); border-radius: 12px; padding: 12px 16px; display: grid; gap: 6px; }
  .code p { margin: 0; }
  .code code { font-size: 22px; font-weight: 700; letter-spacing: .02em; }
  .row { display: flex; gap: 10px; }
</style>
