<script lang="ts">
  // Orders, messages and reviews from earlier big versions, kept on this computer or, in the browser
  // version, in the seller's account (lib/history.ts, lib/webcarry.ts). Shows nothing when there is no older copy.
  import { onMount } from "svelte";
  import { hasHistory, olderHistories, removeHistory, type History, type PastOrder } from "../lib/history";
  import { fill, t } from "../lib/i18n";
  import { IS_WEB } from "../lib/webseller";

  let { part }: { part: "sales" | "purchases" | "messages" } = $props();
  let list = $state<(History & { from: string })[]>([]);
  onMount(async () => { if (hasHistory()) list = await olderHistories(); });
  const when = (ms: number) => new Date(ms).toLocaleDateString();
  // Copies made by 0.9.7-0.9.9 keep message times in microseconds, and may name a buyer after the
  // seller's own shop: count the time in milliseconds, and take names only from what was bought.
  const msgWhen = (t: number) => when(t > 1e14 ? Math.floor(t / 1000) : t);
  const shopOf = (h: History, who: string) => h.purchases.find(o => o.with === who && o.shop)?.shop ?? "";
  const total = (o: PastOrder) => [o.price, o.currency].filter(Boolean).join(" ");
  const title = { sales: "phSales", purchases: "phPurchases", messages: "phMessages" } as const;
  const rows = (h: History) => (part === "messages" ? h.messages : h[part]);
  // Two presses: the first asks, the second removes the whole copy of that version.
  let asking = $state("");
  async function remove(v: string) {
    if (asking !== v) { asking = v; return; }
    if (await removeHistory(v)) list = list.filter(h => h.from !== v);
    asking = "";
  }
</script>

{#each list as h (h.from)}
  {#if rows(h).length}
    <details class="past">
      <summary>{fill($t(title[part]), h.from, rows(h).length)}</summary>
      <p class="muted small">{$t(IS_WEB ? "phNoteWeb" : "phNote")}{#if h.private === false} {$t("phNoPrivate")}{/if}</p>
      <p class="small"><button class="link" onclick={() => remove(h.from)}>{asking === h.from ? $t("phDeleteSure") : $t(IS_WEB ? "phDeleteWeb" : "phDelete")}</button></p>
      {#if part === "messages"}
        <div class="scroll"><table>
          <thead><tr><th>{$t("fDate")}</th><th>{$t("phWith")}</th><th></th></tr></thead>
          <tbody>
            {#each h.messages.slice().sort((a, b) => (b.time > 1e14 ? b.time / 1000 : b.time) - (a.time > 1e14 ? a.time / 1000 : a.time)) as m (m.id)}
              <tr><td>{msgWhen(m.time)}</td><td>{m.web ? [m.name, m.with].filter(Boolean).join(" · ") || "website" : shopOf(h, m.with) || m.with.slice(0, 12) + "…"}<br><i class="muted">{m.mine ? $t("phMe") : $t("phThem")}</i></td><td class="txt">{m.text}</td></tr>
            {/each}
          </tbody>
        </table></div>
      {:else}
        <div class="scroll"><table>
          <thead><tr><th>{$t("fDate")}</th><th>{$t("sTitle")}</th><th>#</th><th>{$t("bkTotal")}</th>
            {#if part === "sales"}<th>{$t("bkBuyer")}</th>{:else}<th>{$t("phShop")}</th>{/if}<th>{$t("bkAddress")}</th></tr></thead>
          <tbody>
            {#each h[part].slice().sort((a, b) => b.time - a.time) as o (o.id)}
              <tr>
                <td>{when(o.time)}{#if o.via === "web"}<br><i class="muted">{$t("phWeb")}</i>{/if}</td>
                <td>{o.product}{o.choices.length ? ` (${o.choices.join(", ")})` : ""}
                  {#if o.personalization}<br><i class="muted">{o.personalization}</i>{/if}
                  {#if o.cancelled}<br><b>{$t("phCancelled")}</b>{/if}
                  {#if o.refunded}<br><b>{fill($t("phRefunded"), o.refunded)}</b>{/if}
                  {#if o.delivered}<br><span class="muted">✓ {$t("phDelivered")}{o.files.length ? `: ${o.files.join(", ")}` : ""}</span>{/if}
                  {#each o.parcels as p}<br><span class="muted">{$t("phTracking")}: {p.carrier} {p.tracking}</span>{/each}
                  {#each o.reviews as r (r.id)}
                    <div class="rev">{"★".repeat(r.rating)}{"☆".repeat(Math.max(0, 5 - r.rating))} {r.comment}
                      {#if r.reply}<br><i class="muted">{$t("phReply")}: {r.reply}</i>{/if}</div>
                  {/each}
                </td>
                <td>{o.quantity}</td><td>{total(o)}</td>
                <td>{part === "sales" ? o.contact : o.shop}</td><td class="addr">{o.address}</td>
              </tr>
            {/each}
          </tbody>
        </table></div>
      {/if}
    </details>
  {/if}
{/each}

<style>
  .past { margin-top: 18px; }
  .past summary { cursor: pointer; font-weight: 600; }
  .small { font-size: 13px; margin: 6px 0 0; }
  .scroll { overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; margin-top: 8px; }
  th, td { text-align: left; padding: 6px 8px; border-bottom: 1px solid var(--line, #e6e6e3); vertical-align: top; }
  .addr, .txt { white-space: pre-wrap; }
  .rev { margin-top: 4px; }
  .link { background: none; border: 0; padding: 0; text-decoration: underline; color: inherit; cursor: pointer; font: inherit; }
</style>
