<script lang="ts">
  import PastHistory from "./PastHistory.svelte";
  // Private buyer–seller conversations, newest first; only the two people can read them.
  import type { AgentPubKey } from "@holochain/client";
  import type { Api, ChatMessage } from "../lib/api";
  import { b64, sameHash } from "../lib/api";
  import { fill, t } from "../lib/i18n";
  import WebMessages from "./WebMessages.svelte";
  import { blockAgent, blocked, unblockAgent } from "../lib/block";

  let { api }: { api: Api } = $props();

  let all: ChatMessage[] = $state([]);
  let names: Record<string, string> = $state({});
  let loaded = $state(false);
  let open = $state("");
  let reply = $state("");
  let busy = $state(false);
  let msg = $state("");
  let q = $state("");
  // Conversations in the app, or with buyers who wrote on peer-craft.com.
  let source = $state<"app" | "web">("app");
  let folder = $state<"inbox" | "starred" | "unread" | "sent" | "all" | "archive" | "trash">("inbox");

  // Starred conversations and saved replies stay on this computer.
  const load_ = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? "") ?? d; } catch { return d; } };
  let starred: string[] = $state(load_("peercraft.starredConvs", []));
  let saved: { name: string; text: string }[] = $state(load_("peercraft.savedReplies", [
    { name: "Thank you", text: "Thank you so much for your order! I'm preparing it now and will let you know as soon as it ships." },
    { name: "Shipped", text: "Good news: your order is on its way. You can follow it with the tracking number in your order." },
  ]));
  $effect(() => { try { localStorage.setItem("peercraft.starredConvs", JSON.stringify(starred)); localStorage.setItem("peercraft.savedReplies", JSON.stringify(saved)); } catch {} });
  // Read / unread and trash are kept on this computer, like stars.
  let seen: string[] = $state(load_("peercraft.readMsgs", load_("peercraft.seenMsgs", [])));
  let trashed: string[] = $state(load_("peercraft.trashedConvs", []));
  let picked: string[] = $state([]);
  $effect(() => { try { localStorage.setItem("peercraft.readMsgs", JSON.stringify(seen)); localStorage.setItem("peercraft.trashedConvs", JSON.stringify(trashed)); } catch {} });
  // Coloured labels and the archive. An archived conversation comes back when the person writes again.
  type Label = { id: string; name: string; color: string };
  const COLORS = ["#d9480f", "#b7791f", "#2b8a3e", "#1971c2", "#7048e8", "#c2255c", "#495057"];
  let labels: Label[] = $state(load_("peercraft.msgLabels", []));
  let labelOf: Record<string, string[]> = $state(load_("peercraft.convLabels", {}));
  let archivedAt: Record<string, number> = $state(load_("peercraft.archivedConvs", {}));
  let byLabel = $state("");
  let editLabels = $state(false);
  let newLabel = $state("");
  $effect(() => { try { localStorage.setItem("peercraft.msgLabels", JSON.stringify(labels)); localStorage.setItem("peercraft.convLabels", JSON.stringify(labelOf)); localStorage.setItem("peercraft.archivedConvs", JSON.stringify(archivedAt)); } catch {} });
  const isArchived = (c: Conv) => (archivedAt[c.key] ?? 0) >= Math.max(0, ...theirs(c).map(m => m.time)) && !!archivedAt[c.key];
  function archive(keys: string[], put: boolean) {
    for (const k of keys) if (put) archivedAt[k] = Date.now() * 1000; else delete archivedAt[k];
    picked = [];
  }
  function addLabel() {
    const name = newLabel.trim();
    if (!name || labels.some(l => l.name.toLowerCase() === name.toLowerCase())) return;
    const color = COLORS.find(c => !labels.some(l => l.color === c)) ?? COLORS[labels.length % COLORS.length];
    labels = [...labels, { id: `l${Date.now()}`, name, color }];
    newLabel = "";
  }
  function dropLabel(id: string) {
    labels = labels.filter(l => l.id !== id);
    for (const k of Object.keys(labelOf)) labelOf[k] = labelOf[k].filter(x => x !== id);
    if (byLabel === id) byLabel = "";
  }
  /** Puts the label on these conversations, or takes it off when all of them have it. */
  function toggleLabel(keys: string[], id: string) {
    const all = keys.every(k => labelOf[k]?.includes(id));
    for (const k of keys) labelOf[k] = all ? labelOf[k].filter(x => x !== id) : [...new Set([...(labelOf[k] ?? []), id])];
  }
  const labelsFor = (k: string) => labels.filter(l => labelOf[k]?.includes(l.id));
  const theirs = (c: Conv) => c.msgs.filter(m => !sameHash(m.from, api.me()));
  const isUnread = (c: Conv) => theirs(c).some(m => !seen.includes(b64(m.hash)));
  const lastMine = (c: Conv) => sameHash(c.msgs[c.msgs.length - 1].from, api.me());
  function markRead(keys: string[], read: boolean) {
    const ids = convs.filter(c => keys.includes(c.key)).flatMap(c => theirs(c).map(m => b64(m.hash)));
    seen = read ? [...new Set([...seen, ...ids])] : seen.filter(x => !ids.includes(x));
    picked = [];
  }
  function trash(keys: string[], put: boolean) { trashed = put ? [...new Set([...trashed, ...keys])] : trashed.filter(k => !keys.includes(k)); picked = []; }
  function openConv(k: string) { open = k; markRead([k], true); }
  const inFolder = (c: Conv, f: typeof folder) => f === "trash" ? trashed.includes(c.key) : trashed.includes(c.key) ? false :
    f === "archive" ? isArchived(c) : isArchived(c) && f !== "all" && f !== "starred" ? false :
    f === "inbox" ? theirs(c).length > 0 : f === "starred" ? starred.includes(c.key) : f === "unread" ? isUnread(c) : f === "sent" ? lastMine(c) : true;
  const day = (us: number) => { const d = new Date(us / 1000); return d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }) : d.toLocaleDateString(undefined, { day: "numeric", month: "short" }); };
  const toggleStar = (k: string) => (starred = starred.includes(k) ? starred.filter(x => x !== k) : [...starred, k]);
  let manage = $state(false);
  let newName = $state("");
  function useSaved(i: number) { const s = saved[i]; if (s) reply = reply.trim() ? `${reply.trim()}\n\n${s.text}` : s.text; }
  function saveCurrent() {
    if (!reply.trim()) return;
    saved = [...saved, { name: newName.trim() || reply.trim().slice(0, 24), text: reply.trim() }];
    newName = "";
  }

  // People the seller blocked (lib/block.ts): their conversations leave every folder.
  let bl = $state(blocked());
  let showBlocked = $state(false);
  function block(c: Conv) {
    if (!confirm(fill($t("blkAsk"), nameOf(c)))) return;
    blockAgent(c.key, nameOf(c));
    bl = blocked(); open = ""; msg = $t("blkDone");
  }
  function unblock(k: string) { unblockAgent(k); bl = blocked(); load(); }

  type Conv = { key: string; other: AgentPubKey; msgs: ChatMessage[] };
  let convs = $derived.by(() => {
    const me = api.me();
    const map = new Map<string, Conv>();
    for (const m of all) {
      const other = sameHash(m.from, me) ? m.to : m.from;
      const key = b64(other);
      if (!map.has(key)) map.set(key, { key, other, msgs: [] });
      map.get(key)!.msgs.push(m);
    }
    return [...map.values()].filter(c => !bl.app.includes(c.key)).sort((a, b) => b.msgs[b.msgs.length - 1].time - a.msgs[a.msgs.length - 1].time);
  });
  let shown = $derived(convs.filter(c =>
    inFolder(c, folder) && (!byLabel || labelOf[c.key]?.includes(byLabel)) &&
    (!q.trim() || nameOf(c).toLowerCase().includes(q.toLowerCase()) || c.msgs.some(m => m.text.toLowerCase().includes(q.toLowerCase())))));
  let current = $derived(convs.find(c => c.key === open) ?? null);

  async function load() {
    all = await api.myMessages().catch(() => []);
    const stores = await api.allStores().catch(() => []);
    for (const s of stores) names[b64(s.author)] = s.value.name;
    if (!open && convs.length) openConv(convs[0].key);
    loaded = true;
  }
  load();

  const nameOf = (c: Conv) => names[c.key] ?? `${$t("buyerShort")} ${c.key.slice(-5)}`;
  const when = (us: number) => new Date(us / 1000).toLocaleString();

  async function send() {
    if (!current || !reply.trim()) return;
    busy = true; msg = "";
    try { await api.sendMessage(current.other, reply.trim(), current.msgs[current.msgs.length - 1].about); reply = ""; await load(); }
    catch (e: any) { msg = e?.message ?? String(e); }
    busy = false;
  }
</script>

<h1>{$t("messages")}</h1>
<div class="srcs" role="tablist">
  <button role="tab" aria-selected={source === "app"} class:on={source === "app"} onclick={() => (source = "app")}>{$t("wmApp")}</button>
  <button role="tab" aria-selected={source === "web"} class:on={source === "web"} onclick={() => (source = "web")}>{$t("wmSite")}</button>
</div>
{#if source === "web"}<WebMessages {api} />
{:else if !loaded}<p class="muted">…</p>
{:else if !convs.length}<div class="empty">{$t("noMessages")}</div>{#if msg}<p class="small muted">{msg}</p>{/if}
  {#if bl.app.length}<p class="small">{$t("blkList")}: {#each bl.app as k (k)}<span>{bl.names[k] || k.slice(-6)} <button class="link small" onclick={() => unblock(k)}>{$t("blkUndo")}</button></span> {/each}</p>{/if}
{:else}
  <div class="box">
    <div class="side">
      <input type="search" bind:value={q} placeholder={$t("msgSearch")} aria-label={$t("msgSearch")} />
      <div class="folders" role="tablist" aria-orientation="vertical">
        {#each [["inbox", "mInbox"], ["starred", "starred"], ["unread", "mUnread"], ["sent", "mSent"], ["all", "all"], ["archive", "mArchive"], ["trash", "mTrash"]] as [f, k]}
          {@const n = convs.filter(c => inFolder(c, f as typeof folder)).length}
          <button role="tab" aria-selected={folder === f} class:on={folder === f} onclick={() => { folder = f as typeof folder; picked = []; }}>{$t(k as any)}<span>{n || ""}</span></button>
        {/each}
      </div>
      <div class="labels">
        <div class="lh"><b class="small">{$t("mLabels")}</b><button class="link small" aria-expanded={editLabels} onclick={() => (editLabels = !editLabels)}>{editLabels ? $t("done") : $t("manage")}</button></div>
        {#each labels as l (l.id)}
          <div class="lb"><button class="lab" style="--lc:{l.color}" aria-pressed={byLabel === l.id} onclick={() => { byLabel = byLabel === l.id ? "" : l.id; picked = []; }}>{l.name}</button>
            {#if editLabels}<input type="color" value={l.color} aria-label={l.name} onchange={e => (l.color = e.currentTarget.value)} /><button class="link danger" aria-label={`${$t("delete")}: ${l.name}`} onclick={() => dropLabel(l.id)}>×</button>{/if}</div>
        {/each}
        {#if editLabels || !labels.length}
          <form class="addl" onsubmit={e => { e.preventDefault(); addLabel(); }}><input bind:value={newLabel} maxlength="24" placeholder={$t("mNewLabel")} aria-label={$t("mNewLabel")} /><button class="ghost sm" disabled={!newLabel.trim()}>+</button></form>
        {/if}
      </div>
      <div class="labels">
        <div class="lh"><b class="small">{$t("blkList")}</b><button class="link small" aria-expanded={showBlocked} onclick={() => (showBlocked = !showBlocked)}>{showBlocked ? $t("done") : bl.app.length || ""}</button></div>
        {#if showBlocked}
          {#each bl.app as k (k)}<div class="lb"><span class="small">{bl.names[k] || k.slice(-6)}</span><button class="link small" onclick={() => unblock(k)}>{$t("blkUndo")}</button></div>{/each}
          {#if !bl.app.length}<p class="small muted">{$t("blkNone")}</p>{/if}
          <p class="small muted">{$t("blkHelp")}</p>
        {/if}
      </div>
    </div>
    <div class="mid">
      <div class="tools">
        <input type="checkbox" aria-label={$t("selectAll")} checked={!!shown.length && picked.length === shown.length} onchange={e => (picked = (e.target as HTMLInputElement).checked ? shown.map(c => c.key) : [])} />
        {#if folder === "trash"}<button class="ghost sm" disabled={!picked.length} onclick={() => trash(picked, false)}>{$t("mRestore")}</button>
        {:else if folder === "archive"}<button class="ghost sm" disabled={!picked.length} onclick={() => archive(picked, false)}>{$t("mUnarchive")}</button>
        {:else}<button class="ghost sm" disabled={!picked.length} onclick={() => archive(picked, true)}>{$t("mArchiveDo")}</button><button class="ghost sm" disabled={!picked.length} onclick={() => trash(picked, true)}>{$t("mTrash")}</button>{/if}
        <button class="ghost sm" disabled={!picked.length} onclick={() => markRead(picked, false)}>{$t("mMarkUnread")}</button>
        <button class="ghost sm" disabled={!picked.length} onclick={() => markRead(picked, true)}>{$t("mMarkRead")}</button>
        {#if labels.length && picked.length}<span class="tolab">{#each labels as l}<button class="lab" style="--lc:{l.color}" aria-pressed={picked.every(k => labelOf[k]?.includes(l.id))} onclick={() => toggleLabel(picked, l.id)}>{l.name}</button>{/each}</span>{/if}
      </div>
      <ul class="list">
        {#each shown as c (c.key)}
          <li class:on={c.key === open} class:unread={isUnread(c)}>
            <input type="checkbox" aria-label={nameOf(c)} checked={picked.includes(c.key)} onchange={() => (picked = picked.includes(c.key) ? picked.filter(x => x !== c.key) : [...picked, c.key])} />
            <button class="st" aria-pressed={starred.includes(c.key)} aria-label={$t("star")} onclick={() => toggleStar(c.key)}>{starred.includes(c.key) ? "★" : "☆"}</button>
            <button class="row1" onclick={() => openConv(c.key)}>
              <span class="nm"><b>{nameOf(c)}</b><span class="muted small">{day(c.msgs[c.msgs.length - 1].time)}</span></span>
              <span class="muted small">{lastMine(c) ? $t("mYou") + " " : ""}{c.msgs[c.msgs.length - 1].text.slice(0, 70)}</span>
              {#if labelsFor(c.key).length}<span class="chips">{#each labelsFor(c.key) as l}<i style="--lc:{l.color}">{l.name}</i>{/each}</span>{/if}
            </button>
          </li>
        {/each}
        {#if !shown.length}<li class="muted small">{$t("noMatches")}</li>{/if}
      </ul>
    </div>
    {#if current}
      <div class="thread">
        <div class="th"><h2>{nameOf(current)}</h2>
          <button class="ghost" aria-pressed={starred.includes(current.key)} onclick={() => toggleStar(current!.key)}>{starred.includes(current.key) ? "★ " + $t("unstar") : "☆ " + $t("star")}</button>
          <button class="ghost" onclick={() => archive([current!.key], !isArchived(current!))}>{isArchived(current) ? $t("mUnarchive") : $t("mArchiveDo")}</button>
          <button class="ghost danger" onclick={() => block(current!)}>{$t("blkDo")}</button></div>
        {#if labels.length}<div class="tolab">{#each labels as l}<button class="lab" style="--lc:{l.color}" aria-pressed={!!labelOf[current.key]?.includes(l.id)} onclick={() => toggleLabel([current!.key], l.id)}>{l.name}</button>{/each}</div>{/if}
        <div class="msgs">
          {#each current.msgs as m (b64(m.hash))}
            <div class="m" class:me={sameHash(m.from, api.me())}><p>{m.text}</p><span class="small muted">{when(m.time)}</span></div>
          {/each}
        </div>
        <div class="saved">
          <span class="small muted">{$t("savedReplies")}:</span>
          {#each saved as s, i}<button class="chip" onclick={() => useSaved(i)} title={s.text}>{s.name}</button>{/each}
          <button class="chip ghost2" onclick={() => (manage = !manage)} aria-expanded={manage}>{manage ? $t("done") : $t("manage")}</button>
        </div>
        {#if manage}
          <div class="manage">
            {#each saved as s, i}
              <div class="sr"><b>{s.name}</b><span class="muted small">{s.text}</span>
                <button class="ghost" onclick={() => (saved = saved.filter((_, j) => j !== i))}>{$t("delete")}</button></div>
            {/each}
            <p class="small muted">{$t("savedHelp")}</p>
            <div class="row"><input bind:value={newName} maxlength="30" placeholder={$t("savedNamePh")} /><button class="ghost" disabled={!reply.trim()} onclick={saveCurrent}>{$t("saveAsReply")}</button></div>
          </div>
        {/if}
        <textarea rows="3" bind:value={reply} maxlength="2000" placeholder={$t("replyPh")}></textarea>
        <button class="btn" onclick={send} disabled={busy || !reply.trim()}>{$t("send")}</button>
        {#if msg}<p class="err">{msg}</p>{/if}
      </div>
    {/if}
  </div>
{/if}
{#if source === "app"}<PastHistory part="messages" />{/if}

<style>
  .srcs { display: flex; gap: 6px; margin: 0 0 14px; }
  .srcs button { all: unset; cursor: pointer; padding: 8px 16px; border-radius: 999px; border: 1px solid var(--line, #e6e6e3); font-weight: 600; }
  .srcs button.on { background: var(--ink, #111); color: var(--bg, #fff); border-color: transparent; }
  .empty { border: 1px dashed var(--line); border-radius: 16px; padding: 28px; color: var(--soft); }
  .box { display: grid; grid-template-columns: 170px 320px minmax(0, 1fr); gap: 20px; }
  @media (max-width: 1100px) { .box { grid-template-columns: 150px minmax(0, 1fr); } .box .thread { grid-column: 1 / -1; } }
  @media (max-width: 760px) { .box { grid-template-columns: 1fr; } }
  .list { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; align-content: start; }
  .list li { display: grid; grid-template-columns: auto auto minmax(0, 1fr); gap: 6px; align-items: start; padding: 8px 8px; border-radius: 10px; border-bottom: 1px solid var(--line); }
  .list li:hover, .list li.on { background: var(--hover); }
  .list li.unread b { font-weight: 800; }
  .list li.unread .nm::before { content: ""; width: 8px; height: 8px; border-radius: 50%; background: var(--brand, #f1641e); margin-right: 6px; display: inline-block; }
  .list input { width: auto; margin-top: 3px; }
  .st { all: unset; cursor: pointer; font-size: 18px; line-height: 1.2; }
  .row1 { all: unset; box-sizing: border-box; cursor: pointer; display: grid; gap: 2px; min-width: 0; }
  .row1 span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .nm { display: flex; justify-content: space-between; gap: 8px; align-items: center; }
  .row1:focus-visible, .st:focus-visible { outline: 3px solid var(--blue); }
  .mid { display: grid; gap: 8px; align-content: start; }
  .tools { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
  .tools input { width: auto; }
  .sm { padding: 4px 10px; font-size: 13px; }
  .thread { display: grid; gap: 10px; align-content: start; }
  .thread h2 { margin: 0; }
  .th { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; } .th h2 { flex: 1; }
  .side { display: grid; gap: 10px; align-content: start; }
  .folders { display: grid; gap: 2px; }
  .folders button { all: unset; cursor: pointer; display: flex; justify-content: space-between; padding: 8px 12px; border-radius: 10px; font-weight: 600; }
  .folders button:hover { background: var(--hover); }
  .folders button.on { background: var(--card); box-shadow: inset 3px 0 0 var(--ink); }
  .folders button span { color: var(--soft); font-weight: 500; }
  .chip { all: unset; cursor: pointer; padding: 6px 12px; border-radius: 999px; border: 1px solid var(--line); font-size: 14px; }
  .folders button:focus-visible, .chip:focus-visible { outline: 3px solid var(--blue); }
  .labels { display: grid; gap: 6px; align-content: start; border-top: 1px solid var(--line); padding-top: 10px; }
  .lh, .lb { display: flex; justify-content: space-between; align-items: center; gap: 6px; }
  .lb input { width: 28px; height: 24px; padding: 0; flex: none; }
  .lab { all: unset; box-sizing: border-box; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; padding: 4px 12px; border-radius: 999px; border: 1px solid var(--line); font-size: 14px; overflow-wrap: anywhere; }
  .lab::before { content: ""; width: 10px; height: 10px; border-radius: 50%; background: var(--lc); flex: none; }
  .lab[aria-pressed="true"] { background: var(--lc); border-color: var(--lc); color: #fff; } .lab[aria-pressed="true"]::before { background: #fff; }
  .lab:focus-visible { outline: 3px solid var(--blue); }
  .addl { display: flex; gap: 6px; } .addl input { min-width: 0; }
  .tolab { display: flex; gap: 6px; flex-wrap: wrap; }
  .chips { display: flex; gap: 4px; flex-wrap: wrap; } .chips i { font-style: normal; font-size: 12px; padding: 1px 8px; border-radius: 999px; background: var(--lc); color: #fff; }
  .saved { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
  .chip.ghost2 { border-style: dashed; }
  .manage { border: 1px solid var(--line); border-radius: 12px; padding: 12px; display: grid; gap: 8px; }
  .sr { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 2px 12px; align-items: center; }
  .sr span { grid-column: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .sr button { grid-row: 1 / span 2; grid-column: 2; }
  .row { display: flex; gap: 8px; }
  .msgs { display: grid; gap: 8px; max-height: 60vh; overflow-y: auto; }
  .m { max-width: 75%; background: var(--card); border-radius: 14px; padding: 8px 12px; justify-self: start; }
  .m.me { justify-self: end; background: var(--mine); }
  .m p { margin: 0 0 2px; white-space: pre-wrap; }
</style>
