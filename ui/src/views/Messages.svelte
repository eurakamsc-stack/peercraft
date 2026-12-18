<script lang="ts">
  // Private buyer–seller conversations, newest first; only the two people can read them.
  import type { AgentPubKey } from "@holochain/client";
  import type { Api, ChatMessage } from "../lib/api";
  import { b64, sameHash } from "../lib/api";
  import { t } from "../lib/i18n";

  let { api }: { api: Api } = $props();

  let all: ChatMessage[] = $state([]);
  let names: Record<string, string> = $state({});
  let loaded = $state(false);
  let open = $state("");
  let reply = $state("");
  let busy = $state(false);
  let msg = $state("");
  let q = $state("");
  let folder = $state<"all" | "starred">("all");

  // Starred conversations and saved replies stay on this computer.
  const load_ = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? "") ?? d; } catch { return d; } };
  let starred: string[] = $state(load_("peercraft.starredConvs", []));
  let saved: { name: string; text: string }[] = $state(load_("peercraft.savedReplies", [
    { name: "Thank you", text: "Thank you so much for your order! I'm preparing it now and will let you know as soon as it ships." },
    { name: "Shipped", text: "Good news: your order is on its way. You can follow it with the tracking number in your order." },
  ]));
  $effect(() => { try { localStorage.setItem("peercraft.starredConvs", JSON.stringify(starred)); localStorage.setItem("peercraft.savedReplies", JSON.stringify(saved)); } catch {} });
  const toggleStar = (k: string) => (starred = starred.includes(k) ? starred.filter(x => x !== k) : [...starred, k]);
  let manage = $state(false);
  let newName = $state("");
  function useSaved(i: number) { const s = saved[i]; if (s) reply = reply.trim() ? `${reply.trim()}\n\n${s.text}` : s.text; }
  function saveCurrent() {
    if (!reply.trim()) return;
    saved = [...saved, { name: newName.trim() || reply.trim().slice(0, 24), text: reply.trim() }];
    newName = "";
  }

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
    return [...map.values()].sort((a, b) => b.msgs[b.msgs.length - 1].time - a.msgs[a.msgs.length - 1].time);
  });
  let shown = $derived(convs.filter(c =>
    (folder === "all" || starred.includes(c.key)) &&
    (!q.trim() || nameOf(c).toLowerCase().includes(q.toLowerCase()) || c.msgs.some(m => m.text.toLowerCase().includes(q.toLowerCase())))));
  let current = $derived(convs.find(c => c.key === open) ?? null);

  async function load() {
    all = await api.myMessages().catch(() => []);
    const stores = await api.allStores().catch(() => []);
    for (const s of stores) names[b64(s.author)] = s.value.name;
    if (!open && convs.length) open = convs[0].key;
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
{#if !loaded}<p class="muted">…</p>
{:else if !convs.length}<div class="empty">{$t("noMessages")}</div>
{:else}
  <div class="box">
    <div class="side">
      <input type="search" bind:value={q} placeholder={$t("msgSearch")} aria-label={$t("msgSearch")} />
      <div class="folders" role="tablist">
        <button role="tab" aria-selected={folder === "all"} class:on={folder === "all"} onclick={() => (folder = "all")}>{$t("all")} ({convs.length})</button>
        <button role="tab" aria-selected={folder === "starred"} class:on={folder === "starred"} onclick={() => (folder = "starred")}>★ {$t("starred")} ({starred.filter(k => convs.some(c => c.key === k)).length})</button>
      </div>
      <ul class="list">
        {#each shown as c (c.key)}
          <li><button class:on={c.key === open} onclick={() => (open = c.key)}>
            <b>{#if starred.includes(c.key)}★ {/if}{nameOf(c)}</b><span class="muted small">{c.msgs[c.msgs.length - 1].text.slice(0, 60)}</span>
          </button></li>
        {/each}
        {#if !shown.length}<li class="muted small">{$t("noMatches")}</li>{/if}
      </ul>
    </div>
    {#if current}
      <div class="thread">
        <div class="th"><h2>{nameOf(current)}</h2>
          <button class="ghost" aria-pressed={starred.includes(current.key)} onclick={() => toggleStar(current!.key)}>{starred.includes(current.key) ? "★ " + $t("unstar") : "☆ " + $t("star")}</button></div>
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

<style>
  .empty { border: 1px dashed var(--line); border-radius: 16px; padding: 28px; color: var(--soft); }
  .box { display: grid; grid-template-columns: 280px minmax(0, 1fr); gap: 24px; }
  @media (max-width: 760px) { .box { grid-template-columns: 1fr; } }
  .list { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; align-content: start; }
  .list button { all: unset; box-sizing: border-box; cursor: pointer; display: grid; gap: 2px; width: 100%; padding: 10px 12px; border-radius: 10px; }
  .list button:hover, .list button.on { background: var(--hover); }
  .list button:focus-visible { outline: 3px solid var(--blue); }
  .thread { display: grid; gap: 10px; align-content: start; }
  .thread h2 { margin: 0; }
  .th { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .side { display: grid; gap: 10px; align-content: start; }
  .folders { display: flex; gap: 6px; flex-wrap: wrap; }
  .folders button, .chip { all: unset; cursor: pointer; padding: 6px 12px; border-radius: 999px; border: 1px solid var(--line); font-size: 14px; }
  .folders button.on { background: var(--ink); color: var(--bg); border-color: var(--ink); }
  .folders button:focus-visible, .chip:focus-visible { outline: 3px solid var(--blue); }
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
