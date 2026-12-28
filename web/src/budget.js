// Free KV allows 1,000 writes a day for the whole site. Visitors' forms (questions, reports, wishes,
// restock and shop notices, downloads) write to KV, so a script could use up the day and stop what
// matters (safety decisions, paid orders, shop keys). Two brakes, neither of which writes to KV:
// - one visitor: at most 10 such requests a minute per form (Rate Limiting binding ANON_POST);
// - all visitors together: at most ANON_DAY a day (a counter in D1, which allows 100,000 writes).
// Past that, visitor forms answer "busy, try again tomorrow" and the rest of the site goes on.
const ANON_DAY = 400;
export const VISITOR_POSTS = new Set(["/api/ask", "/api/founders", "/api/ideas", "/api/notify/start", "/api/restock", "/api/review", "/api/guard/report", "/api/gift/check"]);
let made = false;
async function db(env) {
  if (!env.VISITS) return null;
  if (!made) { await env.VISITS.prepare("CREATE TABLE IF NOT EXISTS anon_writes (day TEXT PRIMARY KEY, n INTEGER)").run(); made = true; }
  return env.VISITS;
}
/** true while visitors may still write today (and counts this one). */
export async function anonWriteOk(env) {
  const d = await db(env).catch(() => null);
  if (!d) return true;
  const day = new Date().toISOString().slice(0, 10);
  const r = await d.prepare("INSERT INTO anon_writes (day, n) VALUES (?1, 1) ON CONFLICT(day) DO UPDATE SET n = n + 1 RETURNING n").bind(day).first().catch(() => null);
  return !r || r.n <= ANON_DAY;
}
/** null when the request may go on, else the answer to send. A child-abuse report always goes on. */
export async function visitorGate(env, request, url, childReport = false) {
  const ip = request.headers.get("cf-connecting-ip") || "";
  const json = (v, status) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json", "cache-control": "no-store", "access-control-allow-origin": "*" } });
  if (env.ANON_POST) {
    const { success } = await env.ANON_POST.limit({ key: url.pathname + "|" + ip }).catch(() => ({ success: true }));
    if (!success) return json({ error: "too many" }, 429);
  }
  if (!(await anonWriteOk(env)) && !childReport) return json({ error: "busy, please try again tomorrow" }, 429);
  return null;
}
