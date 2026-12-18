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
    <ul class="list">
      {#each convs as c (c.key)}
        <li><button class:on={c.key === open} onclick={() => (open = c.key)}>
          <b>{nameOf(c)}</b><span class="muted small">{c.msgs[c.msgs.length - 1].text.slice(0, 60)}</span>
        </button></li>
      {/each}
    </ul>
    {#if current}
      <div class="thread">
        <h2>{nameOf(current)}</h2>
        <div class="msgs">
          {#each current.msgs as m (b64(m.hash))}
            <div class="m" class:me={sameHash(m.from, api.me())}><p>{m.text}</p><span class="small muted">{when(m.time)}</span></div>
          {/each}
        </div>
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
  .msgs { display: grid; gap: 8px; max-height: 60vh; overflow-y: auto; }
  .m { max-width: 75%; background: var(--card); border-radius: 14px; padding: 8px 12px; justify-self: start; }
  .m.me { justify-self: end; background: var(--mine); }
  .m p { margin: 0 0 2px; white-space: pre-wrap; }
</style>
