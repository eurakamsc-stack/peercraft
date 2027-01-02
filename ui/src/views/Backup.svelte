<script lang="ts">
  import type { Api } from "../lib/api";
  import { archive, isBackup, makeBackup, renameIds, restoreBackup, restoreExtras, trustOf, type ShopBackup } from "../lib/backup";
  import { isLocked, lock, unlock, type Locked } from "../lib/lock";
  import { requestMove } from "../lib/movekey";
  import { followOldShop } from "../lib/carry";
  import { fill, t } from "../lib/i18n";
  import RecoveryKey from "./RecoveryKey.svelte";
  import RecoverShop from "./RecoverShop.svelte";

  // Shop backup. FULL (recommended): shop, listings, past sales with buyers' addresses,
  // messages and this computer's settings, locked with the seller's password. If the
  // computer is lost, restoring it on a new one brings everything back and asks the site
  // to put the new shop in place of the old one. QUICK: shop and listings only, no password.
  // hasShop: recovery key on top to turn it on, or (no shop yet) to bring a shop back with it.
  let { api, done, hasShop = true }: { api: Api; done?: () => void; hasShop?: boolean } = $props();
  let busy = $state(false);
  let msg = $state("");
  let came = $state(false); // a shop came back here
  let prog = $state(""); // listings put back so far
  let ok = $state("");
  let pw = $state(""), pw2 = $state("");
  let locked = $state<Locked | null>(null), openPw = $state("");
  let last = $state(Number(localStorage.getItem("peercraft.lastBackup") || 0));
  let past = $state(archive());

  function download(name: string, value: unknown) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(value)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  const fileName = (b: ShopBackup, kind: string) =>
    `${(b.store.name || "shop").replace(/[^\w-]+/g, "-")}-${kind}-${new Date().toISOString().slice(0, 10)}.json`;

  async function saveFull() {
    msg = ""; ok = "";
    if (pw.length < 8) { msg = $t("bkPwShort"); return; }
    if (pw !== pw2) { msg = $t("bkPwDiff"); return; }
    busy = true;
    try {
      const b = await makeBackup(api, true, true);
      if (!b) { msg = $t("bkNoShop"); return; }
      download(fileName(b, "full-backup"), await lock(b, pw));
      last = Date.now(); localStorage.setItem("peercraft.lastBackup", String(last));
      ok = fill($t("bkFullSaved"), b.products.length, b.sales?.length ?? 0);
      if (b.left_out?.length) msg = fill($t("bkNoFiles"), b.left_out.join(", "));
      pw = ""; pw2 = "";
    } catch (e: any) { msg = e?.message ?? String(e); }
    finally { busy = false; }
  }

  async function saveQuick() {
    busy = true; msg = ""; ok = "";
    try {
      const b = await makeBackup(api);
      if (!b) { msg = $t("bkNoShop"); return; }
      download(fileName(b, "backup"), b);
      ok = $t("bkSaved").replace("{n}", String(b.products.length));
    } catch (e: any) { msg = e?.message ?? String(e); }
    finally { busy = false; }
  }

  async function pick(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    (e.target as HTMLInputElement).value = "";
    if (!f) return;
    msg = ""; ok = ""; locked = null;
    try {
      const b = JSON.parse(await f.text());
      if (isLocked(b)) { locked = b; return; }
      if (!isBackup(b)) { msg = $t("bkBadFile"); return; }
      await restore(b);
    } catch (e: any) { msg = e?.message ?? String(e); }
  }
  async function openLocked() {
    if (!locked) return;
    busy = true; msg = "";
    try {
      const b = await unlock(locked, openPw);
      if (!b) { msg = $t("bkPwWrong"); return; }
      if (!isBackup(b)) { msg = $t("bkBadFile"); return; }
      locked = null; openPw = "";
      await restore(b, true);
    } finally { busy = false; }
  }
  // wasLocked: opened with the seller's password. A plain file only gives listings and harmless settings.
  async function restore(b: ShopBackup, wasLocked = false) {
    busy = true;
    try {
      const trust = await trustOf(api, b, wasLocked);
      const r = await restoreBackup(api, b, (n, all) => (prog = `${n} / ${all}`)).finally(() => (prog = ""));
      const n = restoreExtras(b, r.created, trust);
      renameIds(r.ids);
      past = archive();
      ok = $t("bkRestored").replace("{n}", String(r.added)) + (r.failed ? " " + $t("bkFailed").replace("{n}", String(r.failed)) : "");
      if (n) ok += " " + fill($t("bkPastBack"), n);
      if (r.created && trust !== "file" && b.store_id && b.move_secret && b.store_id !== r.storeId) {
        followOldShop(b.store_id, r.storeId, b.move_secret, r.ids);
        if (await requestMove(b.store_id, r.storeId, b.move_secret)) ok += " " + $t("bkMoveAsked");
      }
      came = true;
      done?.();
    } catch (e: any) { msg = e?.message ?? String(e); }
    finally { busy = false; }
  }
  const ago = (ms: number) => Math.floor((Date.now() - ms) / 86_400_000);
  const when = (ms: number) => new Date(ms).toLocaleDateString();
</script>

<div class="panel bk">
  {#if hasShop}<h2>{$t("bkTitle")}</h2>
  <p class="muted">{$t("bkFullHelp")}</p>{/if}
  {#if hasShop}<RecoveryKey {api} />{:else}<RecoverShop {api} done={() => { came = true; done?.(); }} />{/if}
  {#if hasShop}
  <p class="last" class:old={!last || ago(last) >= 7}>{last ? fill($t("bkLast"), when(last), ago(last)) : $t("bkNever")}</p>

  <div class="box">
    <b>{$t("bkFull")}</b>
    <div class="pw">
      <input type="password" placeholder={$t("bkPw")} bind:value={pw} autocomplete="new-password" />
      <input type="password" placeholder={$t("bkPw2")} bind:value={pw2} autocomplete="new-password" />
    </div>
    <p class="muted small">{$t("bkPwNote")}</p>
    <div class="row">
      <button class="btn" onclick={saveFull} disabled={busy}>{busy ? "…" : $t("bkFullSave")}</button>
      <button class="link" onclick={saveQuick} disabled={busy}>{$t("bkQuick")}</button>
    </div>
    <p class="muted small">💡 {$t("bkWhere")}</p>
  </div>
  {/if}

  <div class="row">
    <label class="ghost file">{$t("bkRestore")}<input type="file" accept=".json,application/json" onchange={pick} disabled={busy} /></label>
  </div>
  <p class="muted small">{$t("bkOwnOnly")}</p>
  {#if locked}
    <div class="box">
      <b>{$t("bkLockedFile")}</b>
      <div class="row"><input type="password" placeholder={$t("bkPw")} bind:value={openPw} onkeydown={e => e.key === "Enter" && openLocked()} />
        <button class="btn" onclick={openLocked} disabled={busy || !openPw}>{$t("bkOpen")}</button></div>
    </div>
  {/if}
  {#if prog}<p class="small" role="status">{$t("bkWorking").replace("{n}", prog)}</p>{/if}
  {#if ok}<p class="okm">✓ {ok}</p>{/if}
  <!-- Opens the window again, so the settings that came back (language, looks) are used at once. -->
  {#if came && !hasShop}<div class="row"><button class="btn" onclick={() => location.reload()}>{$t("bkOpenShop")} →</button></div>{/if}
  {#if msg}<p class="err">{msg}</p>{/if}

  {#if past && past.sales.length}
    <details class="past">
      <summary>{fill($t("bkPastTitle"), past.sales.length)}</summary>
      <p class="muted small">{fill($t("bkPastNote"), when(past.saved))}</p>
      <div class="scroll"><table>
        <thead><tr><th>{$t("fDate")}</th><th>{$t("sTitle")}</th><th>#</th><th>{$t("bkTotal")}</th><th>{$t("bkBuyer")}</th><th>{$t("bkAddress")}</th></tr></thead>
        <tbody>
          {#each past.sales.slice().sort((a, b) => b.time - a.time) as s}
            <tr><td>{when(s.time)}</td><td>{s.product}{s.choices.length ? ` (${s.choices.join(", ")})` : ""}{#if s.personalization}<br><i class="muted">{s.personalization}</i>{/if}</td>
              <td>{s.quantity}</td><td>{s.price} {s.currency}</td><td>{s.contact}</td><td class="addr">{s.address}</td></tr>
          {/each}
        </tbody>
      </table></div>
    </details>
  {/if}
</div>

<style>
  .bk { display: grid; gap: 12px; max-width: none; margin-bottom: 28px; }
  .box { display: grid; gap: 10px; border: 1px solid var(--line, #e6e6e3); border-radius: 14px; padding: 16px; }
  .pw { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .pw input, .box input { min-width: 0; }
  .row { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; }
  .file { display: inline-flex; align-items: center; cursor: pointer; }
  .file input { display: none; }
  .link { background: none; border: 0; padding: 0; text-decoration: underline; color: inherit; cursor: pointer; font: inherit; font-size: 14px; }
  .okm { color: var(--ok); font-weight: 600; margin: 0; }
  .small { font-size: 13px; margin: 0; }
  .last { margin: 0; font-weight: 600; }
  .last.old { color: var(--bad, #b91c1c); }
  .past summary { cursor: pointer; font-weight: 600; }
  .scroll { overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; margin-top: 8px; }
  th, td { text-align: left; padding: 6px; border-bottom: 1px solid var(--line, #eee); vertical-align: top; }
  .addr { white-space: pre-line; }
  @media (max-width: 560px) { .pw { grid-template-columns: 1fr; } }
</style>
