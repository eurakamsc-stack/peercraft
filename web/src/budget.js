// Free KV allows 1,000 writes a day for the whole site. Visitors' forms (questions, reports, wishes,
// restock and shop notices, downloads) write to KV, so a script could use up the day and stop what
// matters (safety decisions, paid orders, shop keys). Brakes, none of which writes to KV:
// - one visitor: at most 10 such requests a minute per form (Rate Limiting binding ANON_POST);
// - one visitor: at most PER_IP accepted ones a day; all visitors together: at most ANON_DAY a day
//   (counters in D1, which allows 100,000 writes a day). Only accepted requests (answer 2xx) count,
//   so refused or broken ones spend nothing.
// Past that, visitor forms answer "busy, try again tomorrow" and the rest of the site goes on.
const ANON_DAY = 400, PER_IP = 20;
export const VISITOR_POSTS = new Set(["/api/ask", "/api/founders", "/api/ideas", "/api/notify/start", "/api/restock", "/api/review", "/api/guard/report"]);
let made = false;
async function db(env) {
  if (!env.VISITS) return null;
  if (!made) {
    await env.VISITS.batch(["CREATE TABLE IF NOT EXISTS anon_writes (day TEXT PRIMARY KEY, n INTEGER)",
      "CREATE TABLE IF NOT EXISTS anon_ip (day TEXT, who TEXT, n INTEGER, PRIMARY KEY (day, who))"].map(q => env.VISITS.prepare(q)));
    made = true;
  }
  return env.VISITS;
}
const today = () => new Date().toISOString().slice(0, 10);
async function who(ip) {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("pcv|" + ipKey(ip))));
  return [...d.slice(0, 10)].map(b => b.toString(16).padStart(2, "0")).join("");
}
/** true while visitors may still write today (all of them, and this one: ip may be ""). */
export async function anonWriteOk(env, ip = "") {
  const d = await db(env).catch(() => null);
  if (!d) return true;
  const day = today();
  const all = await d.prepare("SELECT n FROM anon_writes WHERE day = ?1").bind(day).first().catch(() => null);
  if (all && all.n >= ANON_DAY) return false;
  if (ip) {
    const me = await d.prepare("SELECT n FROM anon_ip WHERE day = ?1 AND who = ?2").bind(day, await who(ip)).first().catch(() => null);
    if (me && me.n >= PER_IP) return false;
  }
  return true;
}
/** Counts one accepted visitor write. */
export async function anonWrote(env, ip = "") {
  const d = await db(env).catch(() => null);
  if (!d) return;
  const day = today();
  const q = [d.prepare("INSERT INTO anon_writes (day, n) VALUES (?1, 1) ON CONFLICT(day) DO UPDATE SET n = n + 1").bind(day)];
  if (ip) q.push(d.prepare("INSERT INTO anon_ip (day, who, n) VALUES (?1, ?2, 1) ON CONFLICT(day, who) DO UPDATE SET n = n + 1").bind(day, await who(ip)));
  if (Math.random() < 0.02) q.push(d.prepare("DELETE FROM anon_ip WHERE day < ?1").bind(day));
  await d.batch(q).catch(() => {});
}
/** null when the request may go on, else the answer to send. A child-abuse report always goes on. */
export async function visitorGate(env, request, url, childReport = false) {
  if (childReport) return null;
  const ip = request.headers.get("cf-connecting-ip") || "";
  const json = (v, status) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json", "cache-control": "no-store", "access-control-allow-origin": "*" } });
  if (env.ANON_POST) {
    const { success } = await env.ANON_POST.limit({ key: url.pathname + "|" + ip }).catch(() => ({ success: true }));
    if (!success) return json({ error: "too many" }, 429);
  }
  if (!(await anonWriteOk(env, ip))) return json({ error: "busy, please try again tomorrow" }, 429);
  return null;
}

// Sellers' own saves (routes that need the shop's secret: "shows at once" changes, listing details,
// sales, shop look, closing and reopening, locked copies) also write to KV, so one shop's app gone
// wrong could use up the day for every other shop. Each shop gets a daily number per kind of save
// (counter in D1, no KV write) and, with the Rate Limiting binding SHOP_POST, 30 a minute.
// Past it the answer is 429 and the app tries again later; orders and payments never pass here.
export const SHOP_DAY = { fresh: 150, attrs: 300, itemsale: 40, look: 40, lookimg: 80, away: 60, vault: 12, late: 60 };
let madeShop = false;
/** Counts one save of this kind for the shop; false when the shop is past today's number. */
export async function shopWriteOk(env, store, kind) {
  const max = SHOP_DAY[kind];
  if (!max || !env.VISITS) return true;
  try {
    if (env.SHOP_POST) {
      const { success } = await env.SHOP_POST.limit({ key: kind + "|" + store }).catch(() => ({ success: true }));
      if (!success) return false;
    }
    if (!madeShop) { await env.VISITS.prepare("CREATE TABLE IF NOT EXISTS shop_writes (day TEXT, store TEXT, kind TEXT, n INTEGER, PRIMARY KEY (day, store, kind))").run(); madeShop = true; }
    const day = today();
    const r = await env.VISITS.prepare("INSERT INTO shop_writes (day, store, kind, n) VALUES (?1, ?2, ?3, 1) ON CONFLICT(day, store, kind) DO UPDATE SET n = n + 1 RETURNING n").bind(day, store, kind).first();
    if (Math.random() < 0.02) await env.VISITS.prepare("DELETE FROM shop_writes WHERE day < ?1").bind(day).run();
    return !r || Number(r.n) <= max;
  } catch { return true; } // a counter that can't be kept never stops a seller
}
/** Wraps a shop-secret check: the secret must be right, and the shop under today's number.
 *  `run(own)` is the route; when the shop was over, its answer is replaced by 429. */
export async function shopLimited(env, kind, owns, run) {
  let over = false;
  const res = await run(async (store, secret) => {
    if (!(await owns(store, secret))) return false;
    if (await shopWriteOk(env, store, kind)) return true;
    over = true;
    return false;
  });
  return over ? new Response(JSON.stringify({ error: "too many today, try again later" }), { status: 429,
    headers: { "content-type": "application/json", "cache-control": "no-store", "access-control-allow-origin": "*" } }) : res;
}

/** One internet connection for the per-visitor limits: an IPv4 address, or the /64 of an IPv6
 *  address (a home connection has a whole /64 of them). */
export function ipKey(ip) {
  ip = String(ip || "");
  if (!ip.includes(":")) return ip;
  const [head, tail = ""] = ip.toLowerCase().split("::");
  const h = head ? head.split(":") : [], t = ip.includes("::") && tail ? tail.split(":") : [];
  const all = [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill("0"), ...t];
  return all.slice(0, 4).map(x => x.replace(/^0+(?=.)/, "")).join(":") + "::/64";
}
