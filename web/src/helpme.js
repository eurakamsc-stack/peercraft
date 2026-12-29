import { dayOf } from "./visits.js";
import { ipKey } from "./budget.js";

// "Can we write to you if you need help?": an optional e-mail box on the first screen of the
// app's setup wizard (ui/src/views/Setup.svelte). Sent only when the person types an address,
// ticks the consent box and presses the button. Kept in D1 (binding VISITS, table helpme), never
// in KV. Only the owner sees the list (peer-craft.com/owner > Yardım isteyenler). Nothing is ever
// e-mailed from here: the owner writes from their own mailbox when they choose.
//   POST /api/helpme          { email, lang, os? } -> { ok }   (from the app: open CORS)
//   GET/POST /api/owner/helpme  owner list; POST { id, status } or { id, remove: true } (Bearer OWNER_KEY)
const STATUS = ["new", "written", "done"];
const PER_HOUR = 5, PER_DAY = 500;
const OS = ["windows", "mac", "linux"];
const EMAIL = /^[^\s@<>"]{1,64}@[^\s@<>"]{1,190}\.[A-Za-z]{2,24}$/;
const TABLE = "CREATE TABLE IF NOT EXISTS helpme (id TEXT PRIMARY KEY, at INTEGER NOT NULL, day TEXT NOT NULL, email TEXT NOT NULL UNIQUE, lang TEXT NOT NULL, country TEXT NOT NULL DEFAULT '', os TEXT NOT NULL DEFAULT '', who TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'new')";
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "POST, OPTIONS" };
const json = (v, status = 200, extra = {}) =>
  new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra } });
export const helpPreflight = () => new Response(null, { headers: cors });

// The sender's IP is never stored: only a short daily hash, to stop one machine flooding the list.
async function who(request, day) {
  const ip = ipKey(request.headers.get("cf-connecting-ip") || "");
  if (!ip) return "";
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("pc-helpme:" + day + ":" + ip));
  return [...new Uint8Array(h).slice(0, 8)].map(b => b.toString(16).padStart(2, "0")).join("");
}

export async function helpJoin(env, request) {
  if (!env.VISITS) return json({ error: "not set up" }, 503, cors);
  const raw = await request.text();
  let b; try { b = raw.length <= 2000 ? JSON.parse(raw) : null; } catch {}
  if (!b || typeof b !== "object") return json({ error: "bad request" }, 400, cors);
  const email = String(b.email ?? "").trim().toLowerCase();
  if (!EMAIL.test(email)) return json({ error: "email" }, 400, cors);
  await env.VISITS.prepare(TABLE).run();
  const now = Date.now(), day = dayOf(now), w = await who(request, day);
  if (w) {
    const { n } = await env.VISITS.prepare("SELECT COUNT(*) AS n FROM helpme WHERE who = ?1 AND at > ?2").bind(w, now - 3600_000).first();
    if (n >= PER_HOUR) return json({ error: "slow" }, 429, cors);
  }
  const { n } = await env.VISITS.prepare("SELECT COUNT(*) AS n FROM helpme WHERE day = ?1").bind(day).first();
  if (n >= PER_DAY) return json({ error: "slow" }, 429, cors);
  const country = /^[A-Z]{2}$/.test(request.cf?.country || "") ? request.cf.country : "";
  const lang = /^[a-z]{2}$/.test(b.lang) ? b.lang : "en", os = OS.includes(b.os) ? b.os : "";
  // The same address again (a second computer, or the wizard opened twice) only refreshes the date.
  await env.VISITS.prepare("INSERT INTO helpme (id, at, day, email, lang, country, os, who) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8) ON CONFLICT(email) DO UPDATE SET at = excluded.at, day = excluded.day, lang = excluded.lang, country = excluded.country, os = excluded.os, who = excluded.who")
    .bind(crypto.randomUUID(), now, day, email, lang, country, os, w).run();
  return json({ ok: true }, 200, cors);
}

export async function ownerHelp(env, request, checkOwner) {
  const bad = await checkOwner(request);
  if (bad) return bad;
  if (!env.VISITS) return json({ list: [] });
  await env.VISITS.prepare(TABLE).run();
  if (request.method === "POST") {
    const { id, status, remove } = await request.json().catch(() => ({}));
    if (remove === true) await env.VISITS.prepare("DELETE FROM helpme WHERE id = ?1").bind(String(id)).run();
    else if (STATUS.includes(status)) await env.VISITS.prepare("UPDATE helpme SET status = ?2 WHERE id = ?1").bind(String(id), status).run();
    else return json({ error: "bad status" }, 400);
  }
  const { results } = await env.VISITS.prepare("SELECT id, at, email, lang, country, os, status FROM helpme ORDER BY at DESC LIMIT 1000").all();
  return json({ list: results });
}
