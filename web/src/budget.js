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
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("pcv|" + ip)));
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
