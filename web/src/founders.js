import { send } from "./mail.js";

// Founding sellers: the first 100 sellers use PeerCraft free for life.
// Seats are split by category; a full category takes a waitlist.
// One KV value (binding MEMBERS, key "founders"): { list: [{ id, name, email, category, link, lang, at, status }] }
//   status: "new" | "accepted" | "rejected" | "wait"
//   GET  /api/founders/seats      seats per category: { seats: { cat: { total, left } } }
//   POST /api/founders            { name, email, category, link, lang } -> { ok, waitlist }
//   GET/POST /api/owner/founders  owner list; POST { id, status } (Bearer OWNER_KEY)

export const SEATS = {
  jewelry: 10, clothing: 7, home: 7, handmade_art: 7, bags: 5, accessories: 5, bath: 5,
  ceramics: 4, candles: 4, textiles: 4, craft: 4, paper: 4, wedding: 4, kids: 4, vintage: 4,
  toys: 3, pets: 2, shoes: 2, books: 2, electronics: 2, other: 1, digital: 10,
};
const KEY = "founders";
const MAX_LIST = 3000;

const json = (v, status = 200) =>
  new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

async function load(env) {
  const v = env.MEMBERS ? await env.MEMBERS.get(KEY, { type: "json" }) : null;
  return v && Array.isArray(v.list) ? v : { list: [] };
}
const save = (env, f) => env.MEMBERS.put(KEY, JSON.stringify(f));

// A seat is held by an accepted seller or an application not yet answered.
const holds = r => r.status === "new" || r.status === "accepted";

function seats(f) {
  const out = {};
  for (const [c, total] of Object.entries(SEATS)) {
    const used = f.list.filter(r => r.category === c && holds(r)).length;
    out[c] = { total, left: Math.max(0, total - used) };
  }
  return out;
}

export async function founderSeats(env) {
  return json({ seats: seats(await load(env)), total: 100 });
}

const clean = (s, n) => String(s ?? "").replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, n);

export async function founderJoin(env, request) {
  if (!env.MEMBERS) return json({ error: "not set up" }, 503);
  let b;
  try { b = await request.json(); } catch { return json({ error: "bad request" }, 400); }
  const name = clean(b.name, 80), email = clean(b.email, 120).toLowerCase(), link = clean(b.link, 200);
  const category = String(b.category || "");
  if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "name_email" }, 400);
  if (!(category in SEATS)) return json({ error: "category" }, 400);
  if (link && !/^(https?:\/\/|@)?[\w.\-/@?=&%#~+:]+$/i.test(link)) return json({ error: "link" }, 400);
  // At most 5 applications per address per hour.
  const ip = request.headers.get("cf-connecting-ip") || "";
  if (ip) {
    const rk = "rl:founders:" + ip, n = Number(await env.MEMBERS.get(rk)) || 0;
    if (n >= 5) return json({ error: "slow" }, 429);
    await env.MEMBERS.put(rk, String(n + 1), { expirationTtl: 3600 });
  }
  const f = await load(env);
  const old = f.list.find(r => r.email === email);
  if (old) return json({ ok: true, again: true, waitlist: old.status === "wait" });
  if (f.list.length >= MAX_LIST) return json({ error: "full" }, 429);
  const waitlist = seats(f)[category].left === 0;
  f.list.push({ id: crypto.randomUUID().slice(0, 8), name, email, category, link, lang: clean(b.lang, 5), at: Date.now(), status: waitlist ? "wait" : "new" });
  await save(env, f);
  // A short note to the owner (var OWNER_EMAIL), when e-mail is set up.
  if (env.OWNER_EMAIL && env.RESEND_API_KEY) {
    const e = s => String(s).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
    try {
      await send(env, env.OWNER_EMAIL, `PeerCraft: yeni kurucu satıcı başvurusu (${name})`,
        `<p><b>${e(name)}</b> (${e(email)}) ${waitlist ? "bekleme listesine katıldı" : "listeye katıldı"}.</p><p>Kategori: ${e(category)}<br>Bağlantı: ${e(link || "–")}</p><p><a href="https://peer-craft.com/owner/">Başvuruları gör</a></p>`);
    } catch (err) {}
  }
  return json({ ok: true, waitlist });
}

export async function ownerFounders(env, request, checkOwner) {
  const bad = await checkOwner(request);
  if (bad) return bad;
  const f = await load(env);
  if (request.method === "POST") {
    const { id, status } = await request.json();
    const r = f.list.find(x => x.id === id);
    if (!r) return json({ error: "unknown" }, 404);
    if (!["new", "accepted", "rejected", "wait"].includes(status)) return json({ error: "bad status" }, 400);
    r.status = status;
    await save(env, f);
  }
  return json({ seats: seats(f), list: f.list });
}
