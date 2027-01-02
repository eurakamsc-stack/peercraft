// Automatic shop backup with a recovery key ("kurtarma anahtarı").
//
// The seller's app makes a recovery key once and shows it to the seller to write down. Every day
// that something changed, the app locks a full backup of the shop (lib/vault.ts: listings, past
// sales with buyers' addresses, messages, settings, the shop's move secret) with that key and sends
// the LOCKED copy here. This side never sees the key: it gets the copy's id and a write code, both
// made from the key by a one-way function, so nobody here can open a copy, read an address or
// take over a shop. On a new computer the seller types the key: the app finds the copy by its id,
// opens it and puts the shop back (then asks for the move, see shopmove.js).
//
// Kept in D1 (binding VISITS; KV's free writes are kept for other things):
//   vault (id, wtok = SHA-256 of the write code, store, gen, parts, size, at, pgen, pparts, psize, pat)
//   vault_parts (id, gen, n, data): the copy in base64 pieces of at most PART characters.
// A new copy is written beside the old one ("p..." columns) and takes its place only when every
// piece is in, so a cut connection never leaves a seller with half a copy.
//   POST /api/vault/begin { id, token, store, secret, size, parts } -> { gen }   (shop proven by owns)
//   PUT  /api/vault/part?id=&gen=&n=   body: base64 text, header x-vault-token -> { ok }
//   POST /api/vault/done { id, token, gen }                          -> { ok, at }
//   POST /api/vault/remove { id, token }                             -> { ok }
//   POST /api/vault/take { id, token, dev } / untake                 -> { ok }
//   GET  /api/vault/<id>      -> { at, parts, size, taken? }   GET /api/vault/<id>/<n> -> base64 text
// "take": which computer has the shop. The desktop app can bring the SAME shop to another computer
// (ui/src/lib/samekey.ts); two computers writing with one shop key would end that shop on the
// network, so the other computer's app asks here first and stops, and its copies are refused (423).
// The mark (random names of copy and computer, a date) stays after the copy is deleted.
// Limits: one copy per key, at most MAX_SIZE characters, a new copy at most once every MIN_GAP per
// key. Copies not renewed for KEEP_DAYS are deleted.
// Room is counted per shop: a shop has at most MAX_IDS keys' copies and SHOP_MAX characters in all
// (finished copies plus the one being sent), so one shop can't take the room of the others.
// All shops together: TOTAL. One D1 database on the free plan holds 500 MB (the 5 GB is for the
// whole account) and this one is shared with orders' paid marks, the safety journal and the rest,
// so TOTAL leaves them room. With a bigger database set the var VAULT_TOTAL_MB.
// A copy that was announced and not finished holds its room for PENDING_EMPTY (no piece sent
// yet) or PENDING (pieces coming in); after that the room is free again for others.
const HEX = /^[0-9a-f]{64}$/;
const ID = /^[A-Za-z0-9_-]{20,120}$/;
export const PART = 1_500_000, MAX_SIZE = 40_000_000, TOTAL = 350_000_000, MIN_GAP = 10 * 60e3, KEEP_DAYS = 400;
export const MAX_IDS = 3, SHOP_MAX = 2 * MAX_SIZE, PENDING_EMPTY = 15 * 60e3, PENDING = 2 * 3600e3;
const totalOf = env => (Number(env.VAULT_TOTAL_MB) > 0 ? Number(env.VAULT_TOTAL_MB) * 1e6 : TOTAL);
const MAX_PARTS = Math.ceil(MAX_SIZE / PART);
const DDL = [
  "CREATE TABLE IF NOT EXISTS vault (id TEXT PRIMARY KEY, wtok TEXT NOT NULL, store TEXT NOT NULL, gen INTEGER NOT NULL DEFAULT 0, parts INTEGER NOT NULL DEFAULT 0, size INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL DEFAULT 0, pgen INTEGER NOT NULL DEFAULT 0, pparts INTEGER NOT NULL DEFAULT 0, psize INTEGER NOT NULL DEFAULT 0, pat INTEGER NOT NULL DEFAULT 0)",
  "CREATE TABLE IF NOT EXISTS vault_parts (id TEXT NOT NULL, gen INTEGER NOT NULL, n INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (id, gen, n))",
  "CREATE TABLE IF NOT EXISTS vault_taken (id TEXT PRIMARY KEY, dev TEXT NOT NULL, at INTEGER NOT NULL, prev TEXT, prev_at INTEGER)",
];
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type, x-vault-token", "access-control-allow-methods": "GET, POST, PUT, OPTIONS" };
const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...cors } });
export const vaultPreflight = () => new Response(null, { headers: cors });

let ready = false;
async function db(env) {
  if (!env.VISITS) return null;
  if (!ready) { await env.VISITS.batch(DDL.map(q => env.VISITS.prepare(q))); ready = true; }
  return env.VISITS;
}
async function sha(s) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, "0")).join("");
}
async function body(request, max = 4000) {
  try { const t = await request.text(); return t.length <= max ? JSON.parse(t) : null; } catch { return null; }
}
const row = (d, id) => d.prepare("SELECT * FROM vault WHERE id = ?1").bind(id).first();
const tokenOk = async (r, token) => !!r && HEX.test(token || "") && r.wtok === (await sha(token));

/** `owns(store, secret)`: true when the secret is the shop's (shoplook.js). */
export async function vaultBegin(env, request, owns) {
  const d = await db(env);
  if (!d) return json({ error: "off" }, 503);
  const b = await body(request);
  const size = Number(b?.size), parts = Number(b?.parts);
  if (!b || !HEX.test(b.id || "") || !HEX.test(b.token || "") || !ID.test(b.store || "") || typeof b.secret !== "string"
    || !Number.isInteger(size) || size < 1 || !Number.isInteger(parts) || parts < 1 || parts !== Math.ceil(size / PART))
    return json({ error: "bad request" }, 400);
  if (size > MAX_SIZE) return json({ error: "too big", max: MAX_SIZE }, 413);
  let r = await row(d, b.id);
  if (r && !(await tokenOk(r, b.token))) return json({ error: "not yours" }, 403);
  const t = await takenBy(d, b.id);
  if (t && t.dev !== b.dev) return json({ error: "moved", at: t.at }, 423);
  if (!(await owns(b.store, b.secret))) return json({ error: "not your shop" }, 403);
  const now = Date.now();
  if (await clearStale(d, now, 20)) r = await row(d, b.id);
  if (r && r.pat && now - r.pat < MIN_GAP) return json({ error: "wait" }, 429);
  // This shop's other copies (other recovery keys): a few at most, and a fixed amount of room.
  const mine = await d.prepare("SELECT COUNT(*) AS ids, COALESCE(SUM(size + psize), 0) AS n FROM vault WHERE store = ?1 AND id != ?2").bind(b.store, b.id).first();
  if (Number(mine?.ids || 0) >= MAX_IDS) return json({ error: "too many copies for this shop" }, 409);
  if (Number(mine?.n || 0) + (r ? r.size : 0) + size > SHOP_MAX) return json({ error: "too big", max: SHOP_MAX }, 413);
  const used = await d.prepare("SELECT COALESCE(SUM(size + psize), 0) AS n FROM vault WHERE id != ?1").bind(b.id).first();
  if (Number(used?.n || 0) + (r ? r.size : 0) + size > totalOf(env)) return json({ error: "full" }, 507);
  const gen = Math.max(now, (r?.gen || 0) + 1, (r?.pgen || 0) + 1);
  // A copy that was started and never finished goes first.
  if (r?.pgen) await d.prepare("DELETE FROM vault_parts WHERE id = ?1 AND gen = ?2").bind(b.id, r.pgen).run();
  if (r) await d.prepare("UPDATE vault SET store = ?2, pgen = ?3, pparts = ?4, psize = ?5, pat = ?6 WHERE id = ?1").bind(b.id, b.store, gen, parts, size, now).run();
  else await d.prepare("INSERT INTO vault (id, wtok, store, pgen, pparts, psize, pat) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)").bind(b.id, await sha(b.token), b.store, gen, parts, size, now).run();
  return json({ gen, part: PART });
}

export async function vaultPart(env, request, url) {
  const d = await db(env);
  if (!d) return json({ error: "off" }, 503);
  const id = url.searchParams.get("id") || "", gen = Number(url.searchParams.get("gen")), n = Number(url.searchParams.get("n"));
  if (!HEX.test(id) || !Number.isInteger(gen) || !Number.isInteger(n) || n < 0 || n >= MAX_PARTS) return json({ error: "bad request" }, 400);
  const r = await row(d, id);
  if (!(await tokenOk(r, request.headers.get("x-vault-token")))) return json({ error: "not yours" }, 403);
  if (r.pgen !== gen || n >= r.pparts) return json({ error: "no such copy" }, 409);
  const data = await request.text();
  const want = n < r.pparts - 1 ? PART : r.psize - PART * (r.pparts - 1);
  if (data.length !== want || !/^[A-Za-z0-9+/=]*$/.test(data)) return json({ error: "bad part" }, 400);
  await d.prepare("INSERT OR REPLACE INTO vault_parts (id, gen, n, data) VALUES (?1, ?2, ?3, ?4)").bind(id, gen, n, data).run();
  return json({ ok: true });
}

export async function vaultDone(env, request) {
  const d = await db(env);
  if (!d) return json({ error: "off" }, 503);
  const b = await body(request);
  if (!b || !HEX.test(b.id || "")) return json({ error: "bad request" }, 400);
  const r = await row(d, b.id);
  if (!(await tokenOk(r, b.token))) return json({ error: "not yours" }, 403);
  if (r.pgen !== Number(b.gen)) return json({ error: "no such copy" }, 409);
  const have = await d.prepare("SELECT COUNT(*) AS n FROM vault_parts WHERE id = ?1 AND gen = ?2").bind(b.id, r.pgen).first();
  if (Number(have?.n) !== r.pparts) return json({ error: "parts missing" }, 409);
  const now = Date.now();
  await d.prepare("UPDATE vault SET gen = pgen, parts = pparts, size = psize, at = ?2, pgen = 0, pparts = 0, psize = 0 WHERE id = ?1").bind(b.id, now).run();
  await d.prepare("DELETE FROM vault_parts WHERE id = ?1 AND gen != ?2").bind(b.id, r.pgen).run();
  return json({ ok: true, at: now });
}

const takenBy = (d, id) => d.prepare("SELECT dev, at, prev, prev_at FROM vault_taken WHERE id = ?1").bind(id).first();
/** `on`: this computer has the shop now. Off: it did not work out, so the one before has it again. */
export async function vaultTake(env, request, on) {
  const d = await db(env);
  if (!d) return json({ error: "off" }, 503);
  const b = await body(request);
  if (!b || !HEX.test(b.id || "") || !HEX.test(b.dev || "")) return json({ error: "bad request" }, 400);
  if (!(await tokenOk(await row(d, b.id), b.token))) return json({ error: "not yours" }, 403);
  const t = await takenBy(d, b.id);
  if (on) {
    if (t?.dev !== b.dev) await d.prepare("INSERT OR REPLACE INTO vault_taken (id, dev, at, prev, prev_at) VALUES (?1, ?2, ?3, ?4, ?5)").bind(b.id, b.dev, Date.now(), t?.dev ?? null, t?.at ?? null).run();
  } else if (t?.dev === b.dev) {
    if (t.prev) await d.prepare("UPDATE vault_taken SET dev = prev, at = prev_at, prev = NULL, prev_at = NULL WHERE id = ?1").bind(b.id).run();
    else await d.prepare("DELETE FROM vault_taken WHERE id = ?1").bind(b.id).run();
  }
  return json({ ok: true });
}

export async function vaultRemove(env, request) {
  const d = await db(env);
  if (!d) return json({ error: "off" }, 503);
  const b = await body(request);
  if (!b || !HEX.test(b.id || "")) return json({ error: "bad request" }, 400);
  const r = await row(d, b.id);
  if (!r) return json({ ok: true });
  if (!(await tokenOk(r, b.token))) return json({ error: "not yours" }, 403);
  await d.prepare("DELETE FROM vault_parts WHERE id = ?1").bind(b.id).run();
  await d.prepare("DELETE FROM vault WHERE id = ?1").bind(b.id).run();
  return json({ ok: true });
}

/** GET /api/vault/<id> and /api/vault/<id>/<n>. */
export async function vaultGet(env, rest) {
  const d = await db(env);
  if (!d) return json({ error: "off" }, 503);
  const [id, nText] = rest.split("/");
  if (!HEX.test(id || "")) return json({ error: "bad request" }, 400);
  const r = await row(d, id);
  const t = nText === undefined && (await takenBy(d, id)), taken = t ? { taken: { dev: t.dev, at: t.at } } : {};
  if (!r || !r.gen) return json({ error: "none", ...taken }, 404);
  if (nText === undefined) return json({ at: r.at, parts: r.parts, size: r.size, ...taken });
  const n = Number(nText);
  if (!Number.isInteger(n) || n < 0 || n >= r.parts) return json({ error: "bad request" }, 400);
  const p = await d.prepare("SELECT data FROM vault_parts WHERE id = ?1 AND gen = ?2 AND n = ?3").bind(id, r.gen, n).first();
  if (!p) return json({ error: "none" }, 404);
  return new Response(p.data, { headers: { "content-type": "text/plain", "cache-control": "no-store", ...cors } });
}

/** Copies that were announced and not finished in time give their room back (at most `max` a call). */
async function clearStale(d, now, max) {
  const stale = (await d.prepare("SELECT id, pgen, pat FROM vault WHERE pgen != 0 AND pat < ?1 ORDER BY pat LIMIT ?2").bind(now - PENDING_EMPTY, max).all()).results || [];
  for (const { id, pgen, pat } of stale) {
    if (pat >= now - PENDING) {
      const got = await d.prepare("SELECT COUNT(*) AS n FROM vault_parts WHERE id = ?1 AND gen = ?2").bind(id, pgen).first();
      if (Number(got?.n || 0) > 0) continue; // pieces are coming in: it has until PENDING
    }
    await d.prepare("DELETE FROM vault_parts WHERE id = ?1 AND gen = ?2").bind(id, pgen).run();
    await d.prepare("UPDATE vault SET pgen = 0, pparts = 0, psize = 0 WHERE id = ?1 AND pgen = ?2").bind(id, pgen).run();
  }
  // Rows with no finished copy left (never finished, now cleared) go too.
  if (stale.length) await d.prepare("DELETE FROM vault WHERE gen = 0 AND pgen = 0").run();
  return stale.length;
}

/** Daily: copies not renewed for KEEP_DAYS, and copies started and never finished. */
export async function vaultCleanup(env) {
  const d = await db(env);
  if (!d) return;
  const now = Date.now();
  const old = (await d.prepare("SELECT id FROM vault WHERE at < ?1 AND pat < ?1").bind(now - KEEP_DAYS * 86400e3).all()).results || [];
  for (const { id } of old) {
    await d.prepare("DELETE FROM vault_parts WHERE id = ?1").bind(id).run();
    await d.prepare("DELETE FROM vault WHERE id = ?1").bind(id).run();
  }
  await clearStale(d, now, 500);
  // Rows with no finished copy left (never finished, now cleared) go too.
  await d.prepare("DELETE FROM vault WHERE gen = 0 AND pgen = 0").run();
}
