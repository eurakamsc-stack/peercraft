// "Shop in the browser" (web/deploy/sellers/): what the website does for it.
//   - SELL_OPEN "1" (or the test site) opens /sell/* and shows two doors on /start/. Unset = closed:
//     /sell/* does not exist and /start/ only offers the app. The owner decides when to open it.
//   - /sell/* goes to the seller service on the node. On the real node it accepts only this Worker.
//   - Sign-in codes: the seller service hands the code to this Worker in its answer, the Worker
//     e-mails it and takes it out of what the visitor gets. No extra password is needed.
//   - Prices: a browser shop costs more than an app shop (members.js WEB_TIERS). syncWebShops asks
//     the service which shops are browser shops and notes it in the membership records.
import { loadMembers, saveMembers, statusOf, tierOf } from "./members.js";
import { send, sellCodeMail } from "./mail.js";
import { DOORS } from "./sell-doors.js";
import { loadAway, pauseShop } from "./away.js";
import { founderMarks } from "./founders.js";

export const sellOpen = env => !!env && (env.SELL_OPEN === "1" || env.TEST_SITE === "1");
export const isSell = url => url.pathname === "/sell" || url.pathname.startsWith("/sell/");
const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
// Between the service and this Worker only.
// Answers of these addresses can hold codes: they are e-mailed here and never passed on.
const CODES = new Set(["/sell/api/code", "/sell/api/email"]);
const INSIDE = new Set(["/sell/api/shops", "/sell/api/accounts", "/sell/api/pause"]);

export async function sellProxy(request, env, url, mail = send) {
  if (!env.NODE_ORIGIN) return new Response("No node", { status: 503 });
  // One spelling only, so nothing else can be read as an inside address further on.
  let path; try { path = decodeURIComponent(url.pathname); } catch { return json({ error: "not found" }, 404); }
  if (path.includes("//") || path.includes("\\") || INSIDE.has(path.replace(/\/+$/, ""))) return json({ error: "not found" }, 404);
  const headers = new Headers(request.headers);
  for (const h of ["host", "authorization", "x-pc-gate"]) headers.delete(h);
  headers.set("x-pc-client", request.headers.get("cf-connecting-ip") || "");
  let res;
  try {
    res = await fetch(new URL(url.pathname + url.search, env.NODE_ORIGIN), {
      method: request.method, headers, body: ["GET", "HEAD"].includes(request.method) ? undefined : request.body, redirect: "manual",
    });
  } catch {
    return json({ error: "server" }, 502);
  }
  if (!CODES.has(path.replace(/\/+$/, ""))) return res;
  const a = await res.json().catch(() => null);
  if (!a) return json({ error: "server" }, 502);
  const { mail: m, ...out } = a;
  if (m) {
    let ok = !!env.RESEND_API_KEY;
    for (const one of [m].flat()) ok = ok && (await sellCodeMail(env, one, mail).catch(() => false));
    if (!ok) return json({ error: "mail" }, 502);
  }
  return json(out, res.status);
}

/** The two doors on /start/, above the download section. */
export const withDoors = res => new HTMLRewriter().on("section#install", { element(e) { e.before(DOORS, { html: true }); } }).transform(res);

/** Terms, privacy and pricing for browser shops (public/sell-legal.js), only while they are open. */
export const SELL_TEXT = new Set(["/terms/", "/privacy/", "/pricing/"]);
export async function withSellText(request, env) {
  // Ask for the whole page: a copy the browser kept from before the opening has no browser shop text.
  const h = new Headers(request.headers);
  for (const k of ["if-none-match", "if-modified-since"]) h.delete(k);
  const res = await env.ASSETS.fetch(new Request(request, { headers: h }));
  if (!res.ok) return res;
  const out = new Response(res.body, res);
  out.headers.delete("etag");
  return new HTMLRewriter().on("head", { element(e) { e.append('<script src="/sell-legal.js"></script>', { html: true }); } }).transform(out);
}

/** Owner page, GET /api/owner/browser: every browser sign-up, also those who have not opened a shop yet.
 *  { open, max, count, accounts: [{ email, created, seen, shop, name, status, price, trial_ends, paid_until }] }
 *  While the seller service is an older one, only the opened shops are listed (no e-mail), `partial`.
 *  POST { shop, account, pause: true | false }: the owner pauses an account by hand, or ends the pause.
 *  Its shop is hidden, new shops and listings are refused; open orders, messages, sign-in and backup
 *  keep working and nothing is deleted. Nothing ever pauses by itself, not even an unpaid plan. */
export async function ownerBrowser(env, request, checkOwner) {
  const bad = await checkOwner(request);
  if (bad) return bad;
  const open = sellOpen(env);
  if (!open || !env.NODE_ORIGIN) return json({ open, max: 0, count: 0, accounts: [] });
  const ask = async p => { const r = await fetch(new URL("/sell/api/" + p, env.NODE_ORIGIN)).catch(() => null); return r && r.ok ? r.json().catch(() => null) : null; };
  let a = await ask("accounts"), count = a?.accounts?.length, partial = false;
  if (!a || !Array.isArray(a.accounts)) {
    const [h, s] = await Promise.all([ask("health"), ask("shops")]);
    if (!h) return json({ error: "service down" }, 502);
    a = { max: h.max, accounts: (s?.shops || []).map(shop => ({ id: "", email: "", created: 0, seen: 0, shop })) };
    count = h.sellers; partial = true;
  }
  if (request.method === "POST") {
    const b = await request.json().catch(() => ({}));
    const x = typeof b.pause === "boolean" && a.accounts.find(y => (b.account ? y.id === b.account : !!b.shop && y.shop === b.shop));
    if (!x) return json({ error: "unknown account" }, 404);
    if (x.id) {
      const r = await fetch(new URL("/sell/api/pause", env.NODE_ORIGIN), { method: "POST", headers: { "content-type": "application/json", origin: new URL(request.url).origin }, body: JSON.stringify({ id: x.id, on: b.pause }) }).catch(() => null);
      if (!r || !r.ok) return json({ error: "service down" }, 502);
      x.paused = b.pause;
    }
    if (x.shop) await pauseShop(env, x.shop, b.pause);
  }
  const m = await loadMembers(env), [away, founders] = await Promise.all([loadAway(env, true), founderMarks(env, m)]);
  return json({ open, max: a.max, count, partial, accounts: a.accounts.sort((x, y) => y.created - x.created).map(x => {
    const r = x.shop && m.stores[x.shop];
    return { ...x, name: r?.name || "", paused: !!x.paused || String(away[x.shop]?.why).startsWith("paused"), founder: founders.shops.has(x.shop) || (!!x.email && founders.emails.has(x.email)), ...(r ? { ...statusOf(env, r), price: tierOf({ ...r, web: true }).price } : {}) };
  }) });
}

/** Notes which shops are browser shops. Nothing changes when the service can't be reached. */
export async function syncWebShops(env) {
  if (!sellOpen(env) || !env.NODE_ORIGIN || !env.MEMBERS) return;
  const r = await fetch(new URL("/sell/api/shops", env.NODE_ORIGIN)).catch(() => null);
  const a = r && r.ok ? await r.json().catch(() => null) : null;
  if (!a || !Array.isArray(a.shops)) return;
  const web = new Set(a.shops), m = await loadMembers(env);
  let changed = false;
  for (const [id, rec] of Object.entries(m.stores)) {
    if (!!rec.web === web.has(id)) continue;
    if (web.has(id)) rec.web = true; else delete rec.web; // moved to the app: the app's price again
    changed = true;
  }
  if (changed) await saveMembers(env, m);
}
