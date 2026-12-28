<script lang="ts">
  // Messages from website buyers (see lib/webinbox.ts). They are locked for this shop's
  // mailbox key; answers go back locked for the buyer, who reads them on peer-craft.com.
  import type { Api } from "../lib/api";
  import { ensureInbox, takeOverInbox, webThreads, replyWeb, type InboxState, type WebThread } from "../lib/webinbox";
  import { fill, t } from "../lib/i18n";
  import { blocked, blockWeb, unblockWeb } from "../lib/block";

  let { api, onCount }: { api: Api; onCount?: (n: number) => void } = $props();
  let st: InboxState | null = $state(null);
  let threads: WebThread[] = $state([]);
  let open = $state("");
  let reply = $state("");
  let busy = $state(false);
  let msg = $state("");
  let ok = $state("");
  const current = $derived(threads.find(x => x.from === open) ?? null);
  const when = (us: number) => new Date(us / 1000).toLocaleString();
  const nameOf = (x: WebThread) => x.name || `${$t("wmWebBuyer")} ${x.from.slice(0, 4)}`;

  async function load() {
    try { st = await ensureInbox(api); } catch (e: any) { msg = e?.message ?? String(e); return; }
    if (st.state === "ready") threads = await webThreads(api, st.shop.hash).catch(() => []);
    onCount?.(threads.length);
    if (!open && threads.length) open = threads[0].from;
  }
  load();

  // Blocked website buyers (lib/block.ts): webThreads leaves them out; the shop tells the postbox.
  let bl = $state(blocked());
  let showBlocked = $state(false);
  async function block(x: WebThread) {
    if (st?.state !== "ready" || !confirm(fill($t("blkWebAsk"), nameOf(x)))) return;
    busy = true; msg = ""; ok = "";
    try { await blockWeb(api, st.shop, x.from, x.email, nameOf(x)); bl = blocked(); open = ""; ok = $t("blkDone"); await load(); }
    catch (e: any) { msg = e?.message ?? String(e); }
    busy = false;
  }
  async function unblock(from: string) {
    busy = true; msg = "";
    try { await unblockWeb(api, st?.state === "ready" ? st.shop : null, from); bl = blocked(); await load(); }
    catch (e: any) { msg = e?.message ?? String(e); }
    busy = false;
  }

  async function takeOver() {
    busy = true; msg = "";
    try { st = await takeOverInbox(api); await load(); } catch (e: any) { msg = e?.message ?? String(e); }
    busy = false;
  }
  async function send() {
    if (!current || !reply.trim() || st?.state !== "ready") return;
    busy = true; msg = ""; ok = "";
    try { await replyWeb(api, st.shop.hash, current, reply.trim().slice(0, 2000)); reply = ""; ok = $t("wmSent"); await load(); }
    catch (e: any) { msg = e?.message ?? String(e); }
    busy = false;
  }
</script>

{#if !st}<p class="muted">{$t("wmOff")}</p>
{:else if st.state === "noshop"}<div class="empty">{$t("bkNoShop")}</div>
{:else if st.state === "elsewhere"}
  <div class="panel"><p>{$t("wmElsewhere")}</p><button class="btn" disabled={busy} onclick={takeOver}>{$t("wmTakeOver")}</button><p class="small muted">{$t("wmTakeOverP")}</p></div>
{:else}
  <p class="small muted lock">🔒 {$t("wmLocked")} {$t("wmBackup")}</p>
  {#if !threads.length}<div class="empty">{$t("wmNone")}</div>
  {:else}
    <div class="box">
      <ul class="list">
        {#each threads as x (x.from)}
          <li class:on={x.from === open}><button onclick={() => { open = x.from; ok = ""; }}>
            <b>{nameOf(x)}</b><span class="muted small">{x.msgs[x.msgs.length - 1].text.slice(0, 70)}</span></button></li>
        {/each}
      </ul>
      {#if current}
        <div class="thread">
          <div class="th"><h2>{nameOf(current)}</h2><button class="ghost danger" disabled={busy} onclick={() => block(current!)}>{$t("blkDo")}</button></div>
          {#if current.email}<p class="small">{fill($t("wmEmail"), current.email)} · <a href="mailto:{current.email}">{$t("wmWrite")}</a></p>{/if}
          <div class="msgs">
            {#each current.msgs as m (m.hash)}
              <div class="m" class:me={m.mine}>
                {#if m.item}<span class="small muted">{fill(m.order ? $t("wmOrder") : $t("wmAbout"), m.item.title)}</span>{/if}
                <p>{m.text}</p><span class="small muted">{when(m.at)}</span>
              </div>
            {/each}
          </div>
          <textarea rows="3" bind:value={reply} maxlength="2000" placeholder={$t("wmReplyPh")}></textarea>
          <button class="btn" onclick={send} disabled={busy || !reply.trim()}>{$t("send")}</button>
          {#if ok}<p class="small ok">✓ {ok}</p>{/if}
        </div>
      {/if}
    </div>
  {/if}
{/if}
{#if st?.state === "ready"}
  {#if ok && !current}<p class="small ok">✓ {ok}</p>{/if}
  <div class="blk">
    <button class="link small" aria-expanded={showBlocked} onclick={() => (showBlocked = !showBlocked)}>{$t("blkList")} ({bl.web.length})</button>
    {#if showBlocked}
      {#each bl.web as k (k)}<div class="row"><span class="small">{bl.names[k] || k.slice(0, 6)}</span><button class="link small" disabled={busy} onclick={() => unblock(k)}>{$t("blkUndo")}</button></div>{/each}
      {#if !bl.web.length}<p class="small muted">{$t("blkNone")}</p>{/if}
    {/if}
  </div>
{/if}
{#if msg}<p class="err">{msg}</p>{/if}

<style>
  .blk { margin-top: 16px; display: grid; gap: 6px; justify-items: start; }
  .blk .row { display: flex; gap: 10px; align-items: center; }
  .th { display: flex; align-items: center; gap: 12px; } .th h2 { flex: 1; }
  .lock { margin: 0 0 12px; }
  .panel { display: grid; gap: 10px; max-width: 640px; }
  .box { display: grid; grid-template-columns: 280px 1fr; gap: 16px; align-items: start; }
  .list { list-style: none; margin: 0; padding: 0; border: 1px solid var(--line, #e6e6e3); border-radius: 12px; overflow: hidden; }
  .list li button { all: unset; box-sizing: border-box; cursor: pointer; display: grid; gap: 2px; width: 100%; padding: 12px 14px; border-bottom: 1px solid var(--line, #e6e6e3); }
  .list li.on button { background: var(--card, #f2f1ee); }
  .thread { display: grid; gap: 10px; }
  .thread h2 { margin: 0; }
  .msgs { display: flex; flex-direction: column; gap: 8px; }
  .m { background: var(--card, #f2f1ee); border-radius: 12px; padding: 10px 14px; max-width: 85%; }
  .m.me { align-self: flex-end; background: #fff1ea; color: #111; }
  .m p { margin: 2px 0; white-space: pre-wrap; }
  .ok { color: #1d7a3a; }
  @media (max-width: 760px) { .box { grid-template-columns: 1fr; } }
</style>
