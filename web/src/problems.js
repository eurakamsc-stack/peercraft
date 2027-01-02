import { send } from "./mail.js";

// "Sipariş sorunları": problems buyers report with an order (on the website's order page or in the
// app). The seller sees them first; here the owner sees them too, and can step in when a seller
// doesn't solve one. The reports live on the network; the node lists them (web_reports, never any
// buyer detail). D1 (binding VISITS, table problems) keeps a copy with the owner's status.
//   hourly cron                problemsCron: fetch new ones, one e-mail to OWNER_EMAIL for all of them
//   GET  /api/owner/problems   fetch new ones, list, newest first (Bearer OWNER_KEY)
//   POST /api/owner/problems   { id, status: "new" | "asked" | "solved" }
const STATUS = ["new", "asked", "solved"];
const REASONS = ["not_received", "not_as_described", "file_problem", "other"];
const KEEP = 500;
const TABLE = "CREATE TABLE IF NOT EXISTS problems (id TEXT PRIMARY KEY, at INTEGER NOT NULL, data TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new', mailed INTEGER NOT NULL DEFAULT 0)";

const json = (v, status = 200) =>
  new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const text = (v, n) => String(v ?? "").slice(0, n);
const ID = /^[A-Za-z0-9_-]{20,80}$/;

/** Copies the node's reports into D1. False when the node could not be asked. */
async function sync(env, node) {
  await env.VISITS.prepare(TABLE).run();
  const list = await node("web_reports", null);
  if (!Array.isArray(list)) return false;
  const have = new Map((await env.VISITS.prepare("SELECT id, data FROM problems").all()).results.map(r => [r.id, r.data]));
  for (const r of list) {
    if (!r || !ID.test(r.id)) continue;
    const at = Math.floor(Number(r.at) / 1000) || 0;
    const data = JSON.stringify({
      order: text(r.order_id, 80), reason: REASONS.includes(r.reason) ? r.reason : "other", text: text(r.message, 2000),
      ordered: Math.floor(Number(r.ordered_at) / 1000) || 0, web: !!r.web, sent: !!r.sent,
      product: text(r.product_id, 80), title: text(r.title, 200), store: text(r.store_id, 80), shop: text(r.store_name, 120),
    });
    if (have.get(r.id) === data) continue;
    await env.VISITS.prepare("INSERT INTO problems (id, at, data) VALUES (?1, ?2, ?3) ON CONFLICT(id) DO UPDATE SET data = excluded.data").bind(r.id, at, data).run();
  }
  return true;
}

export async function problemsCron(env, node, mail = send) {
  if (!env.VISITS || !(await sync(env, node))) return;
  if (!env.RESEND_API_KEY || !env.OWNER_EMAIL) return;
  const { n } = await env.VISITS.prepare("SELECT COUNT(*) AS n FROM problems WHERE mailed = 0 AND status = 'new'").first();
  if (!n) return;
  // The buyer's own words stay in the panel, out of the e-mail.
  const ok = await mail(env, env.OWNER_EMAIL, `PeerCraft: ${n} yeni sipariş sorunu`,
    `<p>Alıcılar siparişleriyle ilgili <b>${n}</b> yeni sorun bildirdi.</p><p><a href="https://peer-craft.com/owner/">Yönetim panelinde</a> "Sipariş sorunları" bölümünden bak. Satıcı da bunları görüyor.</p>`);
  if (ok !== false) await env.VISITS.prepare("UPDATE problems SET mailed = 1 WHERE mailed = 0").run();
}

export async function ownerProblems(env, request, checkOwner, node) {
  const bad = await checkOwner(request);
  if (bad) return bad;
  if (!env.VISITS) return json({ list: [], node: false });
  let up = true;
  if (request.method === "POST") {
    const { id, status } = await request.json().catch(() => ({}));
    if (!STATUS.includes(status)) return json({ error: "bad status" }, 400);
    await env.VISITS.prepare(TABLE).run();
    await env.VISITS.prepare("UPDATE problems SET status = ?2 WHERE id = ?1").bind(String(id), status).run();
  } else up = await sync(env, node);
  const { results } = await env.VISITS.prepare("SELECT id, at, data, status FROM problems ORDER BY at DESC LIMIT " + KEEP).all();
  return json({ node: up, list: results.map(r => ({ ...JSON.parse(r.data), id: r.id, at: r.at, status: r.status })) });
}
