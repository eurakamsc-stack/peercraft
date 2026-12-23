<script lang="ts">
  // Settings > Helpers: who helps with this shop, and which shops this person helps (lib/team.ts).
  import { b64, sameHash, type Api } from "../lib/api";
  import { myShop } from "../lib/backup";
  import { fill, t } from "../lib/i18n";
  import { addHelper, AGENT, answer, dropHelper, helping, setRights, team, teamCheck, type Help, type Helper } from "../lib/team";

  let { api, go }: { api: Api; go: (v: "helping") => void } = $props();
  let me = $derived(b64(api.me()));
  let shop = $state<boolean | null>(null);
  let code = $state(""), name = $state(""), orders = $state(true), listings = $state(true);
  let busy = $state(false), note = $state(""), copied = $state(false);
  $effect(() => { myShop(api).then(s => (shop = !!s)).catch(() => {}); teamCheck(api).catch(() => {}); });

  async function run(f: () => Promise<unknown>) {
    if (busy) return;
    busy = true; note = "";
    try { await f(); } catch (e: any) { note = e?.message ?? String(e); }
    busy = false;
  }
  function add() {
    const id = code.trim();
    if (!AGENT.test(id)) { note = $t("tmBadCode"); return; }
    if (id === me) { note = $t("tmOwn"); return; }
    if ($team.some(h => h.id === id)) { note = $t("tmHave"); return; }
    if (!orders && !listings) { note = $t("tmPick"); return; }
    run(async () => { await addHelper(api, id, name.trim() || id.slice(0, 10), orders, listings); code = name = ""; await teamCheck(api); });
  }
  function rights(h: Helper, o: boolean, l: boolean) { setRights(h, o, l); teamCheck(api).catch(() => {}); }
  const remove = (h: Helper) => confirm(fill($t("tmRemoveAsk"), h.name)) && run(() => dropHelper(api, h));
  const leave = (h: Help) => confirm(fill($t("tmLeaveAsk"), h.shop.value.name)) && run(() => answer(api, h, false));
  async function copy() { await navigator.clipboard.writeText(me); copied = true; setTimeout(() => (copied = false), 1500); }
</script>

<h1>{$t("nTeam")}</h1>
<section class="panel">
  <h2>{$t("tmTitle")}</h2>
  <p>{$t("tmHow")}</p>
  <p class="muted">{$t("tmOpen")}</p>
  {#each $team as h (h.id)}
    <div class="one">
      <div class="top"><b>{h.name}</b><span class={h.on ? "ok" : "muted"}>{h.on ? "✓ " + $t("tmOn") : $t("tmWait")}</span>
        <button class="link" disabled={busy} onclick={() => remove(h)}>{$t("tmRemove")}</button></div>
      <label class="ck"><input type="checkbox" checked={h.orders} onchange={e => rights(h, e.currentTarget.checked, h.listings)} /> {$t("tmOrders")}</label>
      <label class="ck"><input type="checkbox" checked={h.listings} onchange={e => rights(h, h.orders, e.currentTarget.checked)} /> {$t("tmList")}</label>
      <details><summary>{$t("tmLog")} ({h.done.length})</summary>
        {#if !h.done.length}<p class="muted small">{$t("tmNone")}</p>{/if}
        <ul>{#each [...h.done].reverse().slice(0, 50) as d}<li><span class="muted">{new Date(d.time).toLocaleString()}</span> {$t(`ta_${d.a}` as any)}: {d.l} <span class={d.why ? "err" : "ok"}>{d.why ? $t(`tm_${d.why}` as any) : "✓ " + $t("tmDone")}</span></li>{/each}</ul>
      </details>
    </div>
  {/each}
  {#if shop === false}<p class="muted">{$t("tmNoShop")}</p>
  {:else if shop}
    <form class="add" onsubmit={e => { e.preventDefault(); add(); }}>
      <h3>{$t("tmAdd")}</h3>
      <p class="muted">{$t("tmStep")}</p>
      <div class="two"><label>{$t("tmName")}<input bind:value={name} maxlength="60" /></label>
        <label>{$t("tmCode")}<input bind:value={code} spellcheck="false" autocomplete="off" placeholder="uhCAk…" /></label></div>
      <label class="ck"><input type="checkbox" bind:checked={orders} /> <span>{$t("tmOrders")}<br /><span class="muted small">{$t("tmOrdersNote")}</span></span></label>
      <label class="ck"><input type="checkbox" bind:checked={listings} /> {$t("tmList")}</label>
      <button class="btn" disabled={busy}>{$t("tmAdd")}</button>
    </form>
  {/if}
  {#if note}<p class="err" role="alert">{note}</p>{/if}
</section>

<section class="panel">
  <h2>{$t("tmMine")}</h2>
  <p class="muted">{$t("tmMineHow")}</p>
  <label>{$t("tmMyCode")}<span class="code"><input readonly value={me} onfocus={e => e.currentTarget.select()} /><button type="button" class="ghost" onclick={copy}>{copied ? $t("copied") : $t("copy")}</button></span></label>
  {#each $helping as h (h.n)}
    <div class="one top">
      {#if h.on}<b>{h.shop.value.name}</b><button class="btn" onclick={() => go("helping")}>{$t("tmGo")}</button><button class="link" disabled={busy} onclick={() => leave(h)}>{$t("tmLeave")}</button>
      {:else}<b>{fill($t("tmInvite"), h.shop.value.name)}</b>
        <button class="btn" disabled={busy} onclick={() => run(() => answer(api, h, true))}>{$t("tmYes")}</button>
        <button class="ghost" disabled={busy} onclick={() => run(() => answer(api, h, false))}>{$t("tmNo")}</button>{/if}
    </div>
  {/each}
</section>

<style>
  .panel { display: grid; gap: 14px; max-width: none; margin-bottom: 28px; }
  p, h2, h3 { margin: 0; }
  .one { border: 1px solid var(--line); border-radius: 14px; padding: 16px; display: grid; gap: 10px; }
  .top { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; }
  .add { display: grid; gap: 12px; border-top: 1px solid var(--line); padding-top: 18px; }
  .two { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 2fr); gap: 14px; }
  .ck { display: flex; gap: 10px; align-items: flex-start; font-weight: 400; }
  .ck input { width: auto; flex: none; margin-top: 4px; }
  .code { display: flex; gap: 8px; } .code input { flex: 1; min-width: 0; font-family: monospace; }
  .add .btn { justify-self: start; }
  ul { margin: 8px 0 0; padding-left: 18px; display: grid; gap: 4px; }
  @media (max-width: 640px) { .two { grid-template-columns: minmax(0, 1fr); } .code { flex-wrap: wrap; } }
</style>
