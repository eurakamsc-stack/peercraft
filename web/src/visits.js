// Visit counts for the owner page, kept as daily totals in D1 (binding VISITS, database
// "peercraft-visits"): visits(day, country, source, page, n). No address, no name, no cookie.
//   POST /api/visit {from, page}   sent by web/public/visit.js when someone arrives from outside
//   GET  /api/owner/visits         totals (Bearer OWNER_KEY)
// D1 and not KV: a busy day here cannot use up the KV writes that orders and shops need.
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|curl|wget|python|headless|monitor|scan|lighthouse/i;
// Visitors coming back from a payment page did not arrive from outside.
const SKIP = /(^|\.)(stripe\.com|paypal\.com|paypal\.me)$/;
const KNOWN = [[/^peercraft$/, "PeerCraft"], [/(^|\.)google\./, "Google"], [/(^|\.)(facebook\.com|fb\.com|fb\.me)$|^facebook$|^fb$/, "Facebook"], [/(^|\.)instagram\.com$|^ig$|^instagram$/, "Instagram"],
  [/^t\.co$|(^|\.)(x|twitter)\.com$|^twitter$|^x$/, "X"], [/(^|\.)pinterest\.|^pin\.it$|^pinterest$/, "Pinterest"], [/(^|\.)tiktok\.com$|^tiktok$/, "TikTok"], [/(^|\.)(youtube\.com|youtu\.be)$|^youtube$/, "YouTube"],
  [/(^|\.)reddit\.com$|^reddit$/, "Reddit"], [/(^|\.)bing\.com$/, "Bing"], [/(^|\.)duckduckgo\.com$/, "DuckDuckGo"], [/(^|\.)yahoo\./, "Yahoo"], [/(^|\.)yandex\./, "Yandex"], [/(^|\.)(chatgpt|openai)\.com$/, "ChatGPT"], [/(^|\.)claude\.ai$/, "Claude"],
  [/(^|\.)linkedin\.com$|^lnkd\.in$/, "LinkedIn"], [/(^|\.)mail\.|^outlook\.|email/, "E-posta"]];
const PAGES = [[/^\/shop\/?$/, "shop"], [/^\/shop\/p\//, "product"], [/^\/shop\/s\//, "store"], [/^\/shop\/c\//, "category"], [/^\/(pricing|faq|help|ideas|contact|roadmap|terms|privacy|prohibited)\/?$/, null], [/^\/(index\.html)?$/, "home"]];
const ROWS_PER_DAY = 1500;
const json = (v, status = 200) =>
  new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

export function sourceOf(from) {
  const h = String(from || "").trim().toLowerCase().replace(/^www\./, "");
  if (!h) return "";
  for (const [re, name] of KNOWN) if (re.test(h)) return name;
  return /^[a-z0-9.-]{3,60}$/.test(h) && h.includes(".") ? h : "other";
}
export function pageOf(path) {
  const p = String(path || "");
  for (const [re, name] of PAGES) { const m = re.exec(p); if (m) return name || m[1]; }
  return "other";
}
export const dayOf = t => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto" }).format(new Date(t));

/** Sent by a page of this site in a normal browser, not by a robot. */
export function isPerson(request) {
  const ua = request.headers.get("user-agent") || "", site = request.headers.get("sec-fetch-site");
  return /^Mozilla\//.test(ua) && !BOT.test(ua) && (!site || site === "same-origin");
}

export async function noteVisit(env, request) {
  const none = () => new Response(null, { status: 204 });
  if (!env.VISITS) return none();
  if (!isPerson(request)) return none();
  const text = await request.text();
  let b; try { b = text.length <= 1000 ? JSON.parse(text) : null; } catch {}
  if (!b || typeof b !== "object" || SKIP.test(String(b.from || "").toLowerCase())) return none();
  const c = /^[A-Z]{2}$/.test(request.cf?.country || "") ? request.cf.country : "";
  const day = dayOf(Date.now());
  // Made-up site names cannot fill the table: past the day's limit they count as "other".
  const { rows } = await env.VISITS.prepare("SELECT COUNT(*) AS rows FROM visits WHERE day = ?1").bind(day).first();
  let source = sourceOf(b.from);
  if (rows >= ROWS_PER_DAY && source.includes(".")) source = "other";
  await env.VISITS.prepare("INSERT INTO visits (day, country, source, page, n) VALUES (?1, ?2, ?3, ?4, 1) ON CONFLICT DO UPDATE SET n = n + 1")
    .bind(day, c, source, pageOf(b.page)).run();
  return none();
}

export async function ownerVisits(env, request, checkOwner) {
  const bad = await checkOwner(request);
  if (bad) return bad;
  if (!env.VISITS) return json({ days: [], countries: [], sources: [], pages: [], today: 0, week: 0, month: 0, total: 0 });
  const days = Array.from({ length: 30 }, (_, i) => dayOf(Date.now() - (29 - i) * 86400_000));
  const top = col => env.VISITS.prepare(`SELECT ${col} AS k, SUM(n) AS n FROM visits WHERE day >= ?1 GROUP BY ${col} ORDER BY n DESC LIMIT 12`).bind(days[0]);
  const [d, c, s, p, t] = await env.VISITS.batch([
    env.VISITS.prepare("SELECT day AS k, SUM(n) AS n FROM visits WHERE day >= ?1 GROUP BY day").bind(days[0]),
    top("country"), top("source"), top("page"), env.VISITS.prepare("SELECT COALESCE(SUM(n), 0) AS n FROM visits")]);
  const by = Object.fromEntries(d.results.map(r => [r.k, r.n]));
  const list = days.map(k => ({ day: k, n: by[k] || 0 })), sum = a => a.reduce((x, r) => x + r.n, 0);
  return json({ days: list, countries: c.results, sources: s.results, pages: p.results,
    today: list[29].n, week: sum(list.slice(-7)), month: sum(list), total: t.results[0].n });
}
