import { dayOf, isPerson } from "./visits.js";

// "What is missing?": wishes sent from peer-craft.com/ideas/, kept in D1 (binding VISITS, table
// ideas). Only the owner reads them; nothing is shown on the site.
//   POST /api/ideas          { text, who, email?, lang } -> { ok }
//   GET/POST /api/owner/ideas  owner list; POST { id, status } or { id, remove: true } (Bearer OWNER_KEY)
const WHO = ["seller", "buyer", "other"];
const STATUS = ["new", "planned", "done", "closed"];
const PER_HOUR = 5, PER_DAY = 300;
const TABLE = "CREATE TABLE IF NOT EXISTS ideas (id TEXT PRIMARY KEY, at INTEGER NOT NULL, day TEXT NOT NULL, who TEXT NOT NULL, lang TEXT NOT NULL, text TEXT NOT NULL, email TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'new')";

const json = (v, status = 200) =>
  new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const clean = (s, n) => String(s ?? "").replace(/[\u0000-\u0009\u000b-\u001f]/g, " ").trim().slice(0, n);

export async function sendIdea(env, request) {
  if (!env.VISITS || !env.MEMBERS) return json({ error: "not set up" }, 503);
  if (!isPerson(request)) return json({ error: "bad request" }, 400);
  const raw = await request.text();
  let b; try { b = raw.length <= 12000 ? JSON.parse(raw) : null; } catch {}
  if (!b || typeof b !== "object") return json({ error: "bad request" }, 400);
  const text = clean(b.text, 2000), email = clean(b.email, 120).toLowerCase();
  if (text.length < 5) return json({ error: "text" }, 400);
  if (email && !/^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/.test(email)) return json({ error: "email" }, 400);
  const ip = request.headers.get("cf-connecting-ip") || "";
  if (ip) {
    const rk = "rl:ideas:" + ip, n = Number(await env.MEMBERS.get(rk)) || 0;
    if (n >= PER_HOUR) return json({ error: "slow" }, 429);
    await env.MEMBERS.put(rk, String(n + 1), { expirationTtl: 3600 });
  }
  await env.VISITS.prepare(TABLE).run();
  const now = Date.now(), day = dayOf(now);
  const { n } = await env.VISITS.prepare("SELECT COUNT(*) AS n FROM ideas WHERE day = ?1").bind(day).first();
  if (n >= PER_DAY) return json({ error: "slow" }, 429);
  await env.VISITS.prepare("INSERT INTO ideas (id, at, day, who, lang, text, email) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)")
    .bind(crypto.randomUUID(), now, day, WHO.includes(b.who) ? b.who : "other", /^[a-z]{2}$/.test(b.lang) ? b.lang : "en", text, email).run();
  return json({ ok: true });
}

export async function ownerIdeas(env, request, checkOwner) {
  const bad = await checkOwner(request);
  if (bad) return bad;
  if (!env.VISITS) return json({ list: [] });
  await env.VISITS.prepare(TABLE).run();
  if (request.method === "POST") {
    const { id, status, remove } = await request.json().catch(() => ({}));
    if (remove === true) await env.VISITS.prepare("DELETE FROM ideas WHERE id = ?1").bind(String(id)).run();
    else if (STATUS.includes(status)) await env.VISITS.prepare("UPDATE ideas SET status = ?2 WHERE id = ?1").bind(String(id), status).run();
    else return json({ error: "bad status" }, 400);
  }
  const { results } = await env.VISITS.prepare("SELECT id, at, who, lang, text, email, status FROM ideas ORDER BY at DESC LIMIT 500").all();
  return json({ list: results });
}
