// Serves the static site. Code runs only for:
//  /cc          tells the page which country the visitor is in (language).
//  /gw/*, /api-health, /dna_hash
//               forwarded to the always-on PeerCraft node when NODE_ORIGIN is set
//               (for example https://node.peer-craft.com). Without it the shop
//               page shows its sample products.
//  /download    sends the visitor to the installer for their computer from the
//               latest public GitHub release (falls back to the releases page).
import { isTest, testSite } from "./testsite.js";
import { isSell, ownerBrowser, sellOpen, sellProxy, syncWebShops, withDoors, SELL_TEXT, withSellText } from "./sell.js";
import { orderLimit, forgetOrderCounts } from "./orderlimit.js";
import { photoHeaders, photoType } from "./imagetype.js";
import { askSend, askAnswered, askPreflight } from "./ask.js";
import { reviewSend, reviewPreflight } from "./review.js";
import { giftBuy, giftCheck, giftList, giftPreflight, giftSession, releaseHeld } from "./giftcard.js";
import { restockCheck, restockCount, restockJoin, restockPreflight, restockStop } from "./restock.js";
import { getLook, getLookImage, owns, saveLook, saveLookImage } from "./shoplook.js";
import { freshPreflight, overlayFromList, saveFresh, withFresh } from "./fresh.js";
import { linkImage, linkPreflight, readLink, readShop } from "./link.js";
import { attrsPreflight, saveAttrs, getAttrs, attrsIndex } from "./attrs.js";
import { itemSalePreflight, itemSales, saveItemSale } from "./itemsale.js";
import { getOrderFile, keepOrderFiles, saveOrderFile } from "./orderfile.js";
import { awayBack, awayKey, awaySet, awayState } from "./away.js";
import { safeHeaders } from "./safeheaders.js";
import { nodeList } from "./nodelist.js";
import { addOldRatings, addOldReviews, carriedSales, carriedSalesInfo, carryGuardAll, movePreflight, movedMap, ownerMoves, shopCarried, shopCarry, shopItemsFrom, shopKey, shopMove, shopMoved } from "./shopmove.js";
import { fx } from "./fx.js";
import { aiListing, aiPreflight, aiStatus } from "./ai.js";
import { appOrderMail, lateMail, lateOwnerMail, mailPreflight, notifyConfirm, notifyInfo, notifyStart, notifyStop, orderMails } from "./mail.js";
import { ownerModerate } from "./moderate.js";
import { checkOwner, filterList, loadMembers, memberInfo, ownerApi, shown, stripeWebhook } from "./members.js";
import { noteDownload, ownerDownloads, tellNewShops } from "./downloads.js";
import { noteOrder, ownerOverview } from "./overview.js";
import { noteVisit, ownerVisits } from "./visits.js";
import { noteShopView, shopHearts, shopStats, statsPreflight } from "./shopstats.js";
import { productFeed } from "./feed.js";
import { founderConfirm, founderDeadlines, founderJoin, founderSeats, ownerFounders } from "./founders.js";
import { ownerIdeas, sendIdea } from "./ideas.js";
import { helpJoin, helpPreflight, ownerHelp } from "./helpme.js";
import { ownerContact, sendContact } from "./contact.js";
import { ownerProblems, problemsCron } from "./problems.js";
import { lateCheck, lateInfo, refundProbe, lateNewDate, latePreflight, lateRule, lateState } from "./late.js";
import { vaultBegin, vaultCleanup, vaultDone, vaultGet, vaultPart, vaultPreflight, vaultRemove, vaultTake } from "./vault.js";
import { leadsCron, ownerLeads, threadsCallback } from "./leads.js";
import { checkout, connectBegin, connectCallback, connectPreflight, connectStatus, connectStop, connectWebhook, paidOrders, paidStatus, refund, refundOrder } from "./stripeconnect.js";
import { seoPage, productImage, sitemap } from "./seo.js";
import { anonWrote, shopLimited, visitorGate, VISITOR_POSTS } from "./budget.js";
import { guardBody, guardHidden, guardList, guardScan, guardStatus, guardValue, idShown, ownerGuard, ownerPhoto, ownerView, reportPreflight, reportSend } from "./guard.js";
//  /api/member/<shop>, /api/stripe-webhook, /api/owner
//               web showcase membership (see members.js).
const NODE_PATHS = ["/api-health", "/dna_hash"];
const REPO = "eurakamsc-stack/peercraft";

async function download(request, env, ctx) {
  const url = new URL(request.url);
  const ua = request.headers.get("user-agent") || "";
  const os = url.searchParams.get("os") ||
    (/Macintosh|Mac OS X/.test(ua) ? "mac" : /Linux|X11/.test(ua) && !/Android/.test(ua) ? "linux" : "win");
  ctx.waitUntil(noteDownload(env, request, ["win", "mac", "linux"].includes(os) ? os : "win").catch(() => {}));
  const ext = { win: ".exe", mac: ".dmg", linux: ".AppImage" }[os] || ".exe";
  const fallback = `https://github.com/${REPO}/releases/latest`;
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: { "user-agent": "peercraft-site", accept: "application/vnd.github+json" },
      cf: { cacheTtl: 300, cacheEverything: true },
    });
    if (!res.ok) return Response.redirect(url.origin + "/#how", 302);
    const rel = await res.json();
    const asset = (rel.assets || []).find(a => a.name.endsWith(ext) && !a.name.endsWith(".blockmap"));
    return Response.redirect(asset ? asset.browser_download_url : fallback, 302);
  } catch {
    return Response.redirect(fallback, 302);
  }
}
// Newest released app version, for the app's "new version" banner and the /start/ page.
// Cached at the edge for 5 minutes, so it follows each release by itself.
async function latest() {
  const headers = { "content-type": "application/json", "cache-control": "public, max-age=300", "access-control-allow-origin": "*" };
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: { "user-agent": "peercraft-site", accept: "application/vnd.github+json" },
      cf: { cacheTtl: 300, cacheEverything: true },
    });
    if (!res.ok) return new Response("null", { status: 502, headers });
    const rel = await res.json();
    const version = String(rel.tag_name || "").replace(/^v/, "");
    if (!/^\d+\.\d+\.\d+$/.test(version)) return new Response("null", { status: 502, headers });
    return new Response(JSON.stringify({ version, date: rel.published_at || "" }), { headers });
  } catch {
    return new Response("null", { status: 502, headers });
  }
}
// Image relay for the app's "Import from another marketplace": marketplace image
// servers often refuse direct downloads from the app (CORS). Only known image hosts.
const IMG_HOSTS = [/(^|\.)etsystatic\.com$/, /^cdn\.shopify\.com$/, /(^|\.)media-amazon\.com$/, /(^|\.)ssl-images-amazon\.com$/,
  /^public-files\.gumroad\.com$/, /(^|\.)gumroad\.com$/, /(^|\.)wp\.com$/, /(^|\.)squarespace-cdn\.com$/, /(^|\.)wixstatic\.com$/, /(^|\.)bigcartel\.com$/];
async function relayImage(url) {
  let u;
  try { u = new URL(url.searchParams.get("u") || ""); } catch { return new Response("Bad url", { status: 400 }); }
  if (u.protocol !== "https:" || !IMG_HOSTS.some(r => r.test(u.hostname))) return new Response("Host not allowed", { status: 403 });
  const res = await fetch(u.toString(), { cf: { cacheTtl: 86400 }, redirect: "follow" });
  const type = photoType(res.headers.get("content-type"));
  const len = Number(res.headers.get("content-length") || 0);
  if (!res.ok || !type || len > 10 * 1024 * 1024) { await res.body?.cancel(); return new Response("Not an image", { status: 415 }); }
  return new Response(res.body, { headers: { ...photoHeaders(type), "access-control-allow-origin": "*", "cache-control": "public, max-age=86400" } });
}
// Public shop data (same for every visitor) is kept at Cloudflare's edge so pages open
// at once: the node takes several seconds to build the product list. A copy older than
// FRESH_MS is still served immediately and refreshed in the background.
// Orders, downloads and anything private are never cached.
const PUBLIC_FNS = ["web_list_products", "web_get_store", "web_store_stats", "web_get_product", "web_product_image", "web_product_photo", "web_store_banner", "web_product_video"];
const FRESH_MS = 60_000;
// web_list_products?page=<n>: the shop page asks for the list in parts, so the first listings
// show at once however many there are. Without ?page the whole list is sent, as before.
const LIST_PAGE = 300;
async function fromNode(target, fn, env) {
  const whole = fn === "web_list_products" ? await nodeList(env, target.pathname.split("/")[2], (f, x) => nodeCall(env, f, x)).catch(() => null) : null;
  const res = whole ? new Response(JSON.stringify(whole), { headers: { "content-type": "application/json" } })
    : await fetch(target, { headers: { accept: "application/json" }, cf: { cacheTtl: 0 } });
  if (!res.ok) return null;
  let body = await res.text();
  if (fn === "web_list_products") body = slimList(await movedFilter(env, await membersFilter(env, body)));
  if (fn === "web_get_product") {
    // A listing that moved here with its shop shows the reviews it got before (shopmove.js).
    try { const pg = JSON.parse(body); if (pg && pg.product) body = JSON.stringify(await addOldReviews(env, pg, id => nodeCall(env, "web_get_product", id))); } catch {}
  }
  body = await withFresh(env, fn, body, payloadOf(target));
  if (fn === "web_get_store") {
    try { const st = JSON.parse(body); if (st && st.id && (await movedMap(env))[st.id]) body = "null"; } catch {}
  }
  // "Since when on PeerCraft": the earlier of the day this network saw the shop and the day the
  // site first saw it (kept through moves from older networks, shopmove.js). Sales are fresh within the hour and include the shop's sales on older networks (carriedSales).
  if (fn === "web_store_stats") {
    try {
      const st = JSON.parse(body), id = payloadOf(target);
      if (st && typeof st === "object" && typeof id === "string") {
        if ((await movedMap(env))[id]) body = "null";
        else {
          const first = Number(((await loadMembers(env)).stores[id] || {}).first || 0);
          if (first > 0 && first < st.opened_at) st.opened_at = first;
          if (Number.isInteger(st.sales)) st.sales += await carriedSales(env, id, s => nodeCall(env, "web_store_stats", s));
          body = JSON.stringify(st);
        }
      }
    } catch {}
    return new Response(body, { headers: { "content-type": "application/json", "cache-control": "public, max-age=3600", "x-pc-fetched": String(Date.now()) } });
  }
  if (fn === "web_get_store" && env.MEMBERSHIP_ENFORCE && env.MEMBERSHIP_ENFORCE !== "0") {
    try { const st = JSON.parse(body); if (st && st.id && !shown(env, (await loadMembers(env)).stores[st.id])) body = "null"; } catch {}
  }
  return new Response(body, { headers: { "content-type": res.headers.get("content-type") || "application/json",
    "cache-control": "public, max-age=86400", "x-pc-fetched": String(Date.now()) } });
}
// The id a public call was asked about (web_get_store / web_store_banner), or "".
export function canonPayload(raw) {
  try {
    const bin = atob(raw.replace(/-/g, "+").replace(/_/g, "/"));
    const v = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(bin, c => c.charCodeAt(0))));
    const sort = x => Array.isArray(x) ? x.map(sort) : x && typeof x === "object" ? Object.fromEntries(Object.keys(x).sort().map(k => [k, sort(x[k])])) : x;
    const bytes = new TextEncoder().encode(JSON.stringify(sort(v)));
    let b = ""; for (const c of bytes) b += String.fromCharCode(c);
    return btoa(b).replace(/\+/g, "-").replace(/\//g, "_");
  } catch { return null; }
}
function payloadOf(target) {
  try { const p = target.searchParams.get("payload"); return p ? JSON.parse(atob(p.replace(/-/g, "+").replace(/_/g, "/"))) : ""; } catch { return ""; }
}
// Shops moved to a new computer (see shopmove.js) are hidden: the new shop takes their place.
async function movedFilter(env, text) {
  try {
    const moved = await movedMap(env);
    if (!Object.keys(moved).length) return text;
    return JSON.stringify((await addOldRatings(env, JSON.parse(text), moved)).filter(p => !p || !p.store || !moved[p.store.id]));
  } catch { return text; }
}
async function membersFilter(env, text) {
  try { return JSON.stringify(await filterList(env, JSON.parse(text))); } catch { return text; }
}
// Each product carries its shop, logo included (often 10-20 KB): send each logo once.
// The shop page fills the others back in (fillLogos in shop/index.html).
function slimList(text) {
  try {
    const list = JSON.parse(text);
    if (!Array.isArray(list)) return text;
    const seen = new Set();
    for (const p of list) {
      const st = p && p.store;
      if (!st || !st.logo) continue;
      if (seen.has(st.id)) st.logo = ""; else seen.add(st.id);
    }
    return JSON.stringify(list);
  } catch { return text; }
}
// The product list also lives in KV ("pub:list"), refreshed every 5 minutes by the cron, so
// a visitor whose Cloudflare location has no copy yet does not wait for the node either.
async function keepList(env, target, res) {
  if (!env.MEMBERS || !res) return;
  const body = await res.clone().text();
  const dna = target.pathname.split("/")[2];
  const old = await env.MEMBERS.get("pub:list", { type: "json" });
  // A big app update starts a fresh network: remember which listing was in which shop, so that
  // sellers can carry their shops over (shopCarry in shopmove.js).
  if (old && old.dna !== dna) {
    try {
      const was = (await env.MEMBERS.get("pub:before", { type: "json" })) || {};
      for (const p of JSON.parse(old.body)) if (p && p.id && p.store) was[p.id] = p.store.id;
      await env.MEMBERS.put("pub:before", JSON.stringify(was));
    } catch {}
  }
  if (!old || old.dna !== dna || old.body !== body) await env.MEMBERS.put("pub:list", JSON.stringify({ dna, at: Date.now(), body }));
}
async function dropFromList(env, target, id, body, request) {
  if (body.trim() !== "null" || typeof id !== "string" || !env.MEMBERS) return;
  const dna = target.pathname.split("/")[2];
  const kept = await env.MEMBERS.get("pub:list", { type: "json" });
  if (!kept || kept.dna !== dna) return;
  const list = JSON.parse(kept.body);
  if (!Array.isArray(list) || !list.some(p => p && p.id === id)) return;
  const i = list.findIndex(p => p && p.id === id);
  const gone = list[i];
  list.splice(i, 1);
  // slimList keeps each shop's logo on its first listing only: hand it on.
  if (gone && gone.store && gone.store.logo) { const nx = list.find(p => p && p.store && p.store.id === gone.store.id); if (nx && !nx.store.logo) nx.store.logo = gone.store.logo; }
  const text = JSON.stringify(list);
  await env.MEMBERS.put("pub:list", JSON.stringify({ dna, at: Date.now(), body: text }));
  const key = new Request(new URL(`/gw/${dna}/peercraft/marketplace/web_list_products`, new URL(request.url).origin).toString(), { method: "GET" });
  await caches.default.put(key, new Response(text, { headers: { "content-type": "application/json", "cache-control": "public, max-age=86400", "x-pc-fetched": String(Date.now()) } }));
}
export async function warmList(env) {
  if (!env.NODE_ORIGIN) return;
  const dna = (await (await fetch(new URL("/dna_hash", env.NODE_ORIGIN))).text()).trim();
  const target = new URL(`/gw/${dna}/peercraft/marketplace/web_list_products`, env.NODE_ORIGIN);
  await keepList(env, target, await fromNode(target, "web_list_products", env));
}
async function cachedPublic(request, target, fn, ctx, env) {
  const cache = caches.default;
  // Keyed by what the node is asked (path + payload), never by the visitor's own query text.
  const key = new Request(new URL(target.pathname + target.search, new URL(request.url).origin).toString(), { method: "GET" });
  let hit = await cache.match(key);
  const refresh = async () => {
    const r = await fromNode(target, fn, env);
    if (r) { await cache.put(key, r.clone()); if (fn === "web_list_products") await keepList(env, target, r); }
    // The node no longer has this listing (deleted, or its shop hidden): take it off the kept list
    // now, even while the node is too slow to send the whole list again.
    if (r && fn === "web_get_product") await dropFromList(env, target, payloadOf(target), await r.clone().text(), request).catch(() => {});
    return r;
  };
  if (!hit && fn === "web_list_products" && env.MEMBERS) {
    const kept = await env.MEMBERS.get("pub:list", { type: "json" });
    if (kept && kept.dna === target.pathname.split("/")[2]) {
      hit = new Response(kept.body, { headers: { "content-type": "application/json", "x-pc-fetched": String(kept.at) } });
      ctx.waitUntil(cache.put(key, hit.clone()).catch(() => {}));
    }
  }
  // Each city keeps its own copy, which can be hours old where nobody looked. The list in KV
  // is renewed every 5 minutes and right after a seller saves: when it is newer, use it.
  const fetched = hit ? Number(hit.headers.get("x-pc-fetched") || 0) : 0;
  if (hit && Date.now() - fetched > FRESH_MS && env.MEMBERS && ["web_list_products", "web_get_product", "web_get_store"].includes(fn)) {
    const kept = await env.MEMBERS.get("pub:list", { type: "json" }).catch(() => null);
    if (kept && kept.at > fetched && kept.dna === target.pathname.split("/")[2]) {
      const old = fn === "web_list_products" ? null : await hit.text();
      const body = old === null ? kept.body : overlayFromList(fn, old, kept.body, payloadOf(target)) || old;
      hit = new Response(body, { headers: { "content-type": "application/json", "cache-control": "public, max-age=86400",
        "x-pc-fetched": String(old === null ? kept.at : fetched) } });
    }
  }
  let res = hit;
  if (hit) {
    if (Date.now() - fetched > FRESH_MS) ctx.waitUntil(refresh().catch(() => {}));
  } else {
    // A cache miss costs a node call: each visitor gets a share (a whole shop page is far below it).
    if (env.PUBLIC_MISS) {
      const ok = await env.PUBLIC_MISS.limit({ key: request.headers.get("cf-connecting-ip") || "" }).then(r => r.success, () => true);
      if (!ok) return new Response("Too many requests", { status: 429, headers: { "retry-after": "60", "cache-control": "no-store" } });
    }
    res = await refresh();
    if (!res) return new Response("Node error", { status: 502, headers: { "cache-control": "no-store" } });
  }
  const out = new Response(res.body, res);
  out.headers.set("cache-control", "no-store");
  return out;
}
// The shop (truthy) when the node knows it (so the app cannot start trials for made-up ids).
async function storeExists(env, id) {
  if (!env.NODE_ORIGIN) return false;
  try {
    const dna = (await (await fetch(new URL("/dna_hash", env.NODE_ORIGIN))).text()).trim();
    const bytes = new TextEncoder().encode(JSON.stringify(id));
    const payload = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_");
    const res = await fetch(new URL(`/gw/${dna}/peercraft/marketplace/web_get_store?payload=${encodeURIComponent(payload)}`, env.NODE_ORIGIN));
    if (!res.ok) return false;
    const st = await res.json();
    return st && st.id === id ? st : null;
  } catch { return null; }
}
// One public zome call through the node gateway: (fn, payload) -> parsed JSON or null.
async function nodeCall(env, fn, input) {
  if (!env.NODE_ORIGIN) return null;
  try {
    const dna = (await (await fetch(new URL("/dna_hash", env.NODE_ORIGIN))).text()).trim();
    const bytes = new TextEncoder().encode(JSON.stringify(input));
    const payload = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_");
    const res = await fetch(new URL(`/gw/${dna}/peercraft/marketplace/${fn}?payload=${encodeURIComponent(payload)}`, env.NODE_ORIGIN));
    return res.ok ? await res.json() : null;
  } catch { return null; }
}
// Sellers' saves that write to KV: the shop's secret, and the shop's daily number (budget.js).
const capped = (env, kind, run) => shopLimited(env, kind, (st, sec) => owns(env, st, sec, id => storeExists(env, id)), run);
/** Like nodeCall, but keeps the node's answer when it refuses (the owner panel shows why). */
async function nodeCallRaw(env, fn, input) {
  if (!env.NODE_ORIGIN) return { ok: false, text: "No node" };
  try {
    const dna = (await (await fetch(new URL("/dna_hash", env.NODE_ORIGIN))).text()).trim();
    const bytes = new TextEncoder().encode(JSON.stringify(input));
    const payload = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_");
    const res = await fetch(new URL(`/gw/${dna}/peercraft/marketplace/${fn}?payload=${encodeURIComponent(payload)}`, env.NODE_ORIGIN));
    return { ok: res.ok, text: await res.text() };
  } catch (e) { return { ok: false, text: String(e) }; }
}
// nodeCall for card payment and gift cards: a hidden listing or shop is not found.
async function shownCall(env, fn, input) {
  const id = typeof input === "string" ? input : input && (input.product_id || input.id);
  if ((fn === "web_get_product" || fn === "web_get_store") && id && !(await idShown(env, String(id)))) return null;
  const v = await nodeCall(env, fn, input);
  return fn === "web_get_product" || fn === "web_get_store" ? guardValue(env, fn, input, v) : v;
}
// After a web order: confirmation to the buyer, note to the seller (see mail.js).
async function afterOrder(env, url, target, lang) {
  const raw = url.searchParams.get("payload") || "";
  const input = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(raw.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0))));
  await keepOrderFiles(env, input).catch(() => {});
  if (!env.RESEND_API_KEY) return;
  const bytes = new TextEncoder().encode(JSON.stringify(input.product_id));
  const payload = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_");
  const pr = await fetch(new URL(target.pathname.replace(/web_place_order$/, "web_get_product") + "?payload=" + encodeURIComponent(payload), env.NODE_ORIGIN));
  if (!pr.ok) return;
  const page = await pr.json();
  await noteOrder(env, page?.product?.store?.id).catch(() => {});
  await orderMails(env, url.origin, input, page, lang);
}
// The node (node.peer-craft.com) answers its gateway only to this Worker (server/Caddyfile checks
// a password), so nobody can skip the safety check by calling it directly. The password is
// GUARD_NODE_KEY when set, else 32 random bytes the Worker makes once and keeps in D1 (binding
// VISITS, table node_gate): it is nobody's other password. The node only holds a bcrypt hash of
// it (from /api/guard/nodehash); with 256 random bits a hash cannot be guessed back.
const plainFetch = globalThis.fetch;
let nodeOrigin = "", nodeKey = "", nodeFrom = "";
async function storedKey(env) {
  if (!env.VISITS) return "";
  await env.VISITS.prepare("CREATE TABLE IF NOT EXISTS node_gate (k TEXT PRIMARY KEY, v TEXT)").run();
  const fresh = [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, "0")).join("");
  await env.VISITS.prepare("INSERT OR IGNORE INTO node_gate (k, v) VALUES ('key', ?1)").bind(fresh).run();
  const row = await env.VISITS.prepare("SELECT v FROM node_gate WHERE k = 'key'").first();
  return (row && row.v) || "";
}
async function gateEnv(env) {
  nodeOrigin = env && env.NODE_ORIGIN ? new URL(env.NODE_ORIGIN).origin : "";
  if (env && env.GUARD_NODE_KEY) { nodeKey = env.GUARD_NODE_KEY; nodeFrom = "k"; return; }
  if (nodeFrom === "d" && nodeKey) return;
  nodeKey = (await storedKey(env).catch(() => "")) || "";
  nodeFrom = nodeKey ? "d" : "";
}
const gateFetch = function (input, init) {
  if (nodeKey && nodeOrigin) {
    const u = typeof input === "string" ? input : input instanceof URL ? input.href : input && input.url;
    if (u && new URL(u).origin === nodeOrigin) {
      const req = new Request(input, init);
      const headers = new Headers(req.headers);
      headers.set("x-pc-gate", nodeKey);
      headers.set("authorization", "Basic " + btoa("site:" + nodeKey));
      return plainFetch(new Request(req, { headers }));
    }
  }
  return plainFetch(input, init);
};
let nodeHash = "";
/** bcrypt hash of the node password, for server/Caddyfile (a hash of a 256-bit secret reveals nothing). */
async function nodeHashPage(env) {
  await gateEnv(env);
  if (!nodeKey) return new Response(JSON.stringify({ hash: "" }), { headers: { "content-type": "application/json" } });
  if (!nodeHash) {
    const { default: bcrypt } = await import("./vendor/bcrypt.js");
    nodeHash = bcrypt.hashSync(nodeKey, bcrypt.genSaltSync(5));
  }
  return new Response(JSON.stringify({ v: 1, hash: nodeHash }), { headers: { "content-type": "application/json", "cache-control": "public, max-age=3600" } });
}
// Function names the node's gateway may be asked for through /gw (web/deploy/entrypoint.sh).
const GW_FNS = new Set(["web_list_products", "web_get_product", "web_product_image", "web_place_order", "web_order_status", "web_download", "web_report",
  "web_product_photo", "web_store_banner", "web_get_store", "web_store_stats", "web_discount", "web_code", "web_download_file", "web_product_video", "web_notes"]);
try { globalThis.fetch = gateFetch; } catch {}

export default {
  // Daily copy of the membership records (kept 35 days), in case one is overwritten by mistake.
  async scheduled(event, env, ctx) {
    await gateEnv(env);
    if (!env.MEMBERS) return;
    // Hourly: "back in stock" e-mails. Daily (03:17): the backups below.
    if (event.cron === "*/5 * * * *") {
      ctx.waitUntil(warmList(env).catch(() => {}).then(() => guardScan(env, (fn, x) => nodeCall(env, fn, x))).catch(() => {}).then(() => tellNewShops(env)).catch(() => {}));
      return;
    }
    ctx.waitUntil(restockCheck(env, undefined, (fn, x) => nodeCall(env, fn, x)).catch(() => {}));
    ctx.waitUntil(forgetOrderCounts(env).catch(() => {}));
    // Gift card parts held for Stripe pages that were never paid go back on the cards.
    ctx.waitUntil(releaseHeld(env, env.STRIPE_CONNECT_KEY).catch(() => {}));
    // Twice a day: Threads search for makers looking for a place to sell (owner panel, leads.js).
    if (event.cron === "23 * * * *") ctx.waitUntil(leadsCron(env).catch(() => {}));
    // Moved shops: what the safety check decided on the old network follows them (guard.js carryGuard).
    if (event.cron === "23 * * * *") ctx.waitUntil(carryGuardAll(env).catch(() => {}));
    // Hourly: problems buyers reported with an order, for the owner panel (problems.js).
    if (event.cron === "23 * * * *") ctx.waitUntil(syncWebShops(env).catch(() => {}));
    if (event.cron === "23 * * * *") ctx.waitUntil(problemsCron(env, (fn, x) => nodeCall(env, fn, x)).catch(() => {}));
    // Hourly: late orders that are due (late.js), a few a run so the run's outside requests are enough.
    if (event.cron === "23 * * * *") ctx.waitUntil(lateCheck(env, (fn, x) => nodeCall(env, fn, x),
      (store, kind, info) => (kind === "stuck" ? lateOwnerMail(env, info) : lateMail(env, "https://peer-craft.com", store, kind, info)), (acct, ref, cents) => refundOrder(env, acct, ref, cents)).catch(() => {}));
    if (event.cron !== "17 3 * * *") return;
    ctx.waitUntil(founderDeadlines(env).catch(() => {}));
    ctx.waitUntil(vaultCleanup(env).catch(() => {}));
    const v = await env.MEMBERS.get("members");
    if (v) await env.MEMBERS.put("backup:members:" + new Date().toISOString().slice(0, 10), v, { expirationTtl: 35 * 86400 });
    const fv = await env.MEMBERS.get("founders");
    if (fv) await env.MEMBERS.put("backup:founders:" + new Date().toISOString().slice(0, 10), fv, { expirationTtl: 35 * 86400 });
    for (const k of ["moved", "moverequests", "itemsales", "carried", "pub:before"]) {
      const x = await env.MEMBERS.get(k);
      if (x) await env.MEMBERS.put(`backup:${k}:` + new Date().toISOString().slice(0, 10), x, { expirationTtl: 35 * 86400 });
    }
  },
  async fetch(request, env, ctx) {
    await gateEnv(env);
    const url = new URL(request.url);
    // The test site only (TEST_SITE "1", web/src/testsite.js): noindex, a "TEST" bar, /sell/*.
    if (isTest(env)) return safeHeaders(await testSite(request, env, url, () => serve(request, env, ctx, url)));
    return safeHeaders(await serve(request, env, ctx, url));
  },
};

async function serve(request, env, ctx, url) {
  {
    if (request.method === "POST" && VISITOR_POSTS.has(url.pathname)) {
      let child = false;
      if (url.pathname === "/api/guard/report") child = await request.clone().json().then(b => b && b.reason === "child", () => false);
      const stop = await visitorGate(env, request, url, child);
      if (stop) return stop;
      const res = await route(request, env, ctx, url);
      if (res.ok) ctx.waitUntil(anonWrote(env, request.headers.get("cf-connecting-ip") || "").catch(() => {}));
      return res;
    }
    return route(request, env, ctx, url);
  }
}

async function route(request, env, ctx, url) {
  {
    if (url.pathname === "/cc") {
      return new Response(JSON.stringify({ c: request.cf?.country || "" }), {
        headers: { "content-type": "application/json", "cache-control": "no-store" },
      });
    }
    if (url.pathname === "/api/fx") return fx(request, ctx);
    // Shop in the browser (src/sell.js): closed until the owner opens it (SELL_OPEN "1").
    if (isSell(url) && sellOpen(env)) return sellProxy(request, env, url);
    if (url.pathname === "/sitemap.xml") return sitemap(env);
    if (url.pathname.startsWith("/shop/img/") && url.pathname.endsWith(".jpg"))
      return (await idShown(env, url.pathname.slice(10, -4))) ? productImage(env, url.pathname.slice(10, -4), url.searchParams.get("v") || "") : new Response("Not found", { status: 404 });
    if (/^\/shop\/[psc]\/./.test(url.pathname) && request.method === "GET") return seoPage(env, url);
    if (url.pathname === "/download") return download(request, env, ctx);
    if (url.pathname === "/api/latest") return latest();
    if (url.pathname.startsWith("/api/member/") && request.method === "GET") {
      // The browser shop's own page asks with ?web=1: a shop made this hour gets its price at once.
      if (url.searchParams.get("web") === "1") await syncWebShops(env).catch(() => {});
      return memberInfo(env, decodeURIComponent(url.pathname.slice(12)), id => storeExists(env, id));
    }
    if (url.pathname === "/api/member" && request.method === "OPTIONS")
      return new Response(null, { headers: { "access-control-allow-origin": "*" } });
    if (url.pathname.startsWith("/api/stripe/") && request.method === "OPTIONS") return connectPreflight();
    if (url.pathname === "/api/stripe/connect/begin" && request.method === "POST") return connectBegin(env, request, (st, sec) => owns(env, st, sec, id => storeExists(env, id)), url.origin);
    if (url.pathname === "/api/stripe/connect/callback" && request.method === "GET") return connectCallback(env, url);
    if (url.pathname === "/api/stripe/connect/disconnect" && request.method === "POST") return connectStop(env, request, (st, sec) => owns(env, st, sec, id => storeExists(env, id)));
    if (url.pathname === "/api/stripe/connect/webhook" && request.method === "POST") return connectWebhook(env, request);
    if (url.pathname.startsWith("/api/stripe/connect/") && request.method === "GET") return connectStatus(env, decodeURIComponent(url.pathname.slice(20)));
    if (url.pathname === "/api/stripe/checkout" && request.method === "POST") return checkout(env, request, (fn, x) => shownCall(env, fn, x), url.origin);
    if (url.pathname === "/api/stripe/paid-orders" && request.method === "POST") return paidOrders(env, request, (st, sec) => owns(env, st, sec, id => storeExists(env, id)));
    if (url.pathname.startsWith("/api/stripe/paid/") && request.method === "GET") return paidStatus(env, decodeURIComponent(url.pathname.slice(17)));
    if (url.pathname === "/api/stripe-webhook" && request.method === "POST") return stripeWebhook(env, request);
    if (url.pathname === "/api/owner") return ownerApi(env, request);
    if (url.pathname === "/api/guard/status" && request.method === "GET") return guardStatus(env);
    if (url.pathname === "/api/guard/hidden" && request.method === "GET") return guardHidden(env, ctx);
    if (url.pathname === "/api/guard/report" && request.method === "OPTIONS") return reportPreflight();
    if (url.pathname === "/api/guard/report" && request.method === "POST") return reportSend(env, request);
    if (url.pathname === "/api/owner/guard") return ownerGuard(env, request, (fn, x) => nodeCall(env, fn, x), ctx);
    if (url.pathname === "/api/guard/nodehash" && request.method === "GET") return nodeHashPage(env);
    if (url.pathname === "/api/owner/moderate") return ownerModerate(env, request, async path => env.NODE_ORIGIN ? (await (await fetch(new URL(path, env.NODE_ORIGIN))).text()).trim() : "", (fn, x) => nodeCallRaw(env, fn, x));
    if (url.pathname === "/api/owner/guard/view") return ownerView(env, request, (fn, x) => nodeCall(env, fn, x));
    if (url.pathname === "/api/owner/guard/photo") return ownerPhoto(env, request, (fn, x) => nodeCall(env, fn, x));
    if (url.pathname === "/api/owner/overview") return ownerOverview(env, request, r => checkOwner(env, r));
    if (url.pathname === "/api/visit") return request.method === "POST" ? noteVisit(env, request).catch(() => new Response(null, { status: 204 })) : new Response("Method not allowed", { status: 405 });
    if (url.pathname === "/api/shopview") return request.method === "POST" ? noteShopView(env, request).catch(() => new Response(null, { status: 204 })) : new Response("Method not allowed", { status: 405 });
    if (url.pathname === "/api/shopstats" && request.method === "OPTIONS") return statsPreflight();
    if (url.pathname === "/api/shophearts" && request.method === "GET") return shopHearts(env, url).catch(() => new Response("{}", { status: 503 }));
    if (url.pathname === "/api/shopstats" && request.method === "POST") return shopStats(env, request, (st, sec) => owns(env, st, sec, id => storeExists(env, id)));
    if (url.pathname.startsWith("/shop/feed/") && request.method === "GET") return productFeed(env, url.pathname.slice(11));
    if (url.pathname === "/api/owner/visits") return ownerVisits(env, request, r => checkOwner(env, r));
    if (url.pathname === "/api/owner/downloads") return ownerDownloads(env, request, r => checkOwner(env, r));
    if (url.pathname === "/api/owner/browser") return ownerBrowser(env, request, r => checkOwner(env, r));
    if (url.pathname === "/api/owner/founders") return ownerFounders(env, request, r => checkOwner(env, r));
    if (url.pathname.startsWith("/api/shop/") && request.method === "OPTIONS") return movePreflight();
    if (url.pathname.startsWith("/api/restock") && request.method === "OPTIONS") return restockPreflight();
    if (url.pathname === "/api/restock" && request.method === "POST") return restockJoin(env, request);
    if (url.pathname.startsWith("/api/restock/count/")) return restockCount(env, decodeURIComponent(url.pathname.slice(19)));
    if (url.pathname === "/api/restock/stop") return restockStop(env, url);
    if (url.pathname === "/api/shop/look" && request.method === "POST") return capped(env, "look", own => saveLook(env, request, own));
    if (url.pathname === "/api/shop/look/img" && request.method === "POST") return capped(env, "lookimg", own => saveLookImage(env, request, own));
    if (url.pathname.startsWith("/api/shop/look/") && request.method === "GET") {
      const [store, img, id] = url.pathname.slice(15).split("/");
      return img === "img" ? getLookImage(env, store, id || "") : getLook(env, store);
    }
    // A seller removed the app (its uninstaller) or closed the shop: hidden, not deleted (away.js).
    if (url.pathname === "/api/shop/away/key" && request.method === "POST") return capped(env, "away", own => awayKey(env, request, own));
    if (url.pathname === "/api/shop/away" && request.method === "POST") return capped(env, "away", own => awaySet(env, request, own, ctx));
    if (url.pathname === "/api/shop/away/state" && request.method === "POST") return awayState(env, request, (st, sec) => owns(env, st, sec, id => storeExists(env, id)));
    if (url.pathname === "/api/shop/back" && request.method === "POST") return capped(env, "away", own => awayBack(env, request, own));
    if (url.pathname === "/api/shop/key" && request.method === "POST") return shopKey(env, request, id => storeExists(env, id));
    if (url.pathname === "/api/shop/move" && request.method === "POST") return shopMove(env, request, id => storeExists(env, id));
    if (url.pathname === "/api/orderfile" && request.method === "POST") return saveOrderFile(env, request, id => shownCall(env, "web_get_product", id));
    if (url.pathname.startsWith("/api/orderfile/") && request.method === "GET") return getOrderFile(env, url.pathname.slice(15));
    if (url.pathname === "/api/itemsale" && request.method === "OPTIONS") return itemSalePreflight();
    if (url.pathname === "/api/itemsale" && request.method === "POST") return capped(env, "itemsale", own => saveItemSale(env, request, own));
    if (url.pathname === "/api/itemsale" && request.method === "GET") return itemSales(env);
    if (url.pathname.startsWith("/api/attrs") && request.method === "OPTIONS") return attrsPreflight();
    if (url.pathname === "/api/attrs" && request.method === "POST") return capped(env, "attrs", own => saveAttrs(env, request, own));
    if (url.pathname === "/api/attrs" && request.method === "GET") return attrsIndex(env);
    if (url.pathname.startsWith("/api/attrs/") && request.method === "GET") return getAttrs(env, decodeURIComponent(url.pathname.slice(11)));
    if (url.pathname === "/api/shop/fresh" && request.method === "OPTIONS") return freshPreflight();
    if (url.pathname === "/api/shop/fresh" && request.method === "POST") return capped(env, "fresh", own => saveFresh(env, request, own));
    if (url.pathname === "/api/shop/carry" && request.method === "OPTIONS") return movePreflight();
    if (url.pathname === "/api/shop/carry" && request.method === "POST") return shopCarry(env, request, id => storeExists(env, id));
    if (url.pathname.startsWith("/api/shop/carried/") && request.method === "GET") return shopCarried(env, url.pathname.slice(18));
    if (url.pathname === "/api/shop/moved" && request.method === "GET") return shopMoved(env);
    if (url.pathname.startsWith("/api/shop/carried-sales/") && request.method === "GET") return carriedSalesInfo(env, url.pathname.slice(24), s => nodeCall(env, "web_store_stats", s));
    if (url.pathname === "/api/shop/items-from" && request.method === "GET") return shopItemsFrom(env);
    if (url.pathname === "/api/owner/moves") return ownerMoves(env, request, r => checkOwner(env, r));
    if (url.pathname === "/api/founders/seats" && request.method === "GET") return founderSeats(env);
    if (url.pathname === "/api/founders" && request.method === "POST") return founderJoin(env, request);
    if (url.pathname === "/api/founders/confirm" && request.method === "GET") return founderConfirm(env, url);
    if (url.pathname === "/api/ideas" && request.method === "POST") return sendIdea(env, request);
    if (url.pathname === "/api/owner/ideas") return ownerIdeas(env, request, r => checkOwner(env, r));
    if (url.pathname === "/api/helpme" && request.method === "OPTIONS") return helpPreflight();
    if (url.pathname === "/api/helpme" && request.method === "POST") return helpJoin(env, request);
    if (url.pathname === "/api/owner/helpme") return ownerHelp(env, request, r => checkOwner(env, r));
    if (url.pathname === "/api/contact" && request.method === "POST") return sendContact(env, request);
    // Late orders: the money-back rule (late.js).
    if (url.pathname.startsWith("/api/late/")) {
      const m = request.method, rest = url.pathname.slice(10), own = (st, sec) => owns(env, st, sec, id => storeExists(env, id));
      if (m === "OPTIONS") return latePreflight();
      if (rest === "rule" && m === "POST") return capped(env, "late", o => lateRule(env, request, o));
      if (rest === "newdate" && m === "POST") return capped(env, "late", o => lateNewDate(env, request, o, (fn, x) => nodeCall(env, fn, x)));
      if (rest === "state" && m === "POST") return lateState(env, request, own);
      if (rest === "probe" && m === "GET") return refundProbe(env);
      if (m === "GET") return lateInfo(env, rest);
    }
    // Automatic locked shop copies (recovery key): vault.js.
    if (url.pathname.startsWith("/api/vault/")) {
      const m = request.method, rest = url.pathname.slice(11);
      if (m === "OPTIONS") return vaultPreflight();
      if (rest === "begin" && m === "POST") return capped(env, "vault", own => vaultBegin(env, request, own));
      if (rest === "part" && m === "PUT") return vaultPart(env, request, url);
      if (rest === "done" && m === "POST") return vaultDone(env, request);
      if (rest === "remove" && m === "POST") return vaultRemove(env, request);
      if ((rest === "take" || rest === "untake") && m === "POST") return vaultTake(env, request, rest === "take");
      if (m === "GET") return vaultGet(env, rest);
    }
    if (url.pathname === "/api/owner/problems") return ownerProblems(env, request, r => checkOwner(env, r), (fn, x) => nodeCall(env, fn, x));
    if (url.pathname === "/api/owner/contact") return ownerContact(env, request, r => checkOwner(env, r));
    if (url.pathname === "/api/owner/leads") return ownerLeads(env, request, r => checkOwner(env, r));
    if (url.pathname === "/api/threads/callback") return threadsCallback(env, request);
    if (url.pathname.startsWith("/api/ai/") && request.method === "OPTIONS") return aiPreflight();
    if (url.pathname.startsWith("/api/ask") && request.method === "OPTIONS") return askPreflight();
    if (url.pathname === "/api/review" && request.method === "OPTIONS") return reviewPreflight();
    if (url.pathname.startsWith("/api/gift/") && request.method === "OPTIONS") return giftPreflight();
    if (url.pathname === "/api/gift/buy" && request.method === "POST") return giftBuy(env, request, (fn, x) => shownCall(env, fn, x), url.origin);
    if (url.pathname.startsWith("/api/gift/session/") && request.method === "GET") return giftSession(env, decodeURIComponent(url.pathname.slice(18)));
    if (url.pathname === "/api/gift/check" && request.method === "POST") return giftCheck(env, request);
    if (url.pathname === "/api/gift/list" && request.method === "POST") return giftList(env, request, (st, sec) => owns(env, st, sec, id => storeExists(env, id)));
    if (url.pathname === "/api/stripe/refund" && request.method === "POST") return refund(env, request, (st, sec) => owns(env, st, sec, id => storeExists(env, id)));
    if (url.pathname === "/api/review" && request.method === "POST") return reviewSend(env, request);
    if (url.pathname === "/api/ask" && request.method === "POST") return askSend(env, request, ctx, id => storeExists(env, id));
    if (url.pathname === "/api/ask/answered" && request.method === "POST") return askAnswered(env, request, th => nodeCall(env, "web_notes", { id: th, kind: "web-reply" }), id => storeExists(env, id));
    if (url.pathname.startsWith("/api/notify/") && request.method === "OPTIONS") return mailPreflight();
    if (url.pathname === "/api/notify/start" && request.method === "POST") return notifyStart(env, request, id => storeExists(env, id), url.origin, (st, sec) => owns(env, st, sec, id => storeExists(env, id)));
    if (url.pathname === "/api/notify/apporder" && request.method === "POST") return appOrderMail(env, request, id => shownCall(env, "web_get_product", id), url.origin);
    if (url.pathname === "/api/notify/confirm" && request.method === "GET") return notifyConfirm(env, url);
    if (url.pathname === "/api/notify/stop" && request.method === "GET") return notifyStop(env, url);
    if (url.pathname.startsWith("/api/notify/") && request.method === "GET") return notifyInfo(env, decodeURIComponent(url.pathname.slice(12)));
    if (url.pathname.startsWith("/api/link") && request.method === "OPTIONS") return linkPreflight();
    if (url.pathname === "/api/link/img" && request.method === "GET") return linkImage(env, url);
    if (url.pathname === "/api/link/shop" && request.method === "POST") return readShop(env, request, id => storeExists(env, id));
    if (url.pathname === "/api/link" && request.method === "POST") return readLink(env, request, id => storeExists(env, id));
    if (url.pathname === "/api/ai/status" && request.method === "GET") return aiStatus(env, url);
    if (url.pathname === "/api/ai/listing" && request.method === "POST") return aiListing(env, request, id => storeExists(env, id));
    if (url.pathname === "/img" && request.method === "GET") return relayImage(url);
    if (url.pathname.startsWith("/gw/") || NODE_PATHS.includes(url.pathname)) {
      if (!env.NODE_ORIGIN) return new Response("No node yet", { status: 503 });
      if (request.method !== "GET") return new Response("Method not allowed", { status: 405 });
      const lang = url.searchParams.get("pclang") || "en";
      url.searchParams.delete("pclang");
      // Only plain paths /gw/<dna>/peercraft/marketplace/<known function>: an encoded name could
      // otherwise reach the node without the checks below.
      const seg = url.pathname.split("/");
      if (url.pathname.startsWith("/gw/") && (url.pathname.includes("%") || seg.length !== 6 || !/^[A-Za-z0-9_-]+$/.test(seg[2]) || seg[3] !== "peercraft" || seg[4] !== "marketplace" || !GW_FNS.has(seg[5])))
        return new Response("Not found", { status: 404 });
      const fn = url.pathname.split("/").pop();
      // The node gets only ?payload=; for public reads it is written one way (sorted keys), so
      // extra query text or a respelled payload cannot dodge the cache below.
      const raw = url.searchParams.get("payload");
      let pay = raw;
      if (raw !== null && PUBLIC_FNS.includes(fn)) { pay = canonPayload(raw); if (pay === null) return new Response("Bad payload", { status: 400 }); }
      const target = new URL(url.pathname + (pay !== null ? "?payload=" + encodeURIComponent(pay) : ""), env.NODE_ORIGIN);
      if (PUBLIC_FNS.includes(fn) || fn === "web_place_order") {
        // Safety check (guard.js): hidden listings and shops are not served, ordered or shown.
        const p = payloadOf(target);
        const id = typeof p === "string" ? p : p && (p.product_id || p.id);
        // An order needs the listing as the site shows it (a changed listing waits for its check).
        const hidden = id && (!(await idShown(env, String(id))) || (fn === "web_place_order" && !(await shownCall(env, "web_get_product", String(id)))));
        if (hidden)
          return fn === "web_place_order" ? new Response(JSON.stringify("This listing is not available."), { status: 403, headers: { "content-type": "application/json", "cache-control": "no-store" } })
            : new Response(fn === "web_get_product" || fn === "web_get_store" ? "null" : '""', { headers: { "content-type": "application/json", "cache-control": "no-store" } });
      }
      if (fn === "web_list_products") {
        const res = await cachedPublic(request, target, fn, ctx, env);
        if (!res.ok) return res;
        let body = await res.text();
        const headers = new Headers(res.headers);
        try {
          let list = await guardList(env, JSON.parse(body));
          const page = url.searchParams.get("page");
          if (Array.isArray(list) && page !== null && /^\d{1,6}$/.test(page)) {
            headers.set("x-pc-pages", String(Math.max(1, Math.ceil(list.length / LIST_PAGE))));
            list = list.slice(Number(page) * LIST_PAGE, (Number(page) + 1) * LIST_PAGE);
          }
          body = JSON.stringify(list);
        } catch {}
        return new Response(body, { status: res.status, headers });
      }
      if (PUBLIC_FNS.includes(fn)) {
        const res = await cachedPublic(request, target, fn, ctx, env);
        if (!res.ok) return res;
        const body = await guardBody(env, fn, payloadOf(target), await res.text());
        return new Response(body, { status: res.status, headers: res.headers });
      }
      if (fn === "web_place_order") { const wait = await orderLimit(env, request, url); if (wait) return wait; }
      const res = await fetch(target, { headers: { accept: request.headers.get("accept") || "*/*" }, cf: { cacheTtl: 0 } });
      if (fn === "web_place_order" && res.ok) ctx.waitUntil(afterOrder(env, url, target, lang).catch(() => {}));
      const out = new Response(res.body, res);
      out.headers.set("cache-control", "no-store");
      return out;
    }
    if (sellOpen(env) && (url.pathname === "/start/" || url.pathname === "/start")) return withDoors(await env.ASSETS.fetch(request));
    if (sellOpen(env) && SELL_TEXT.has(url.pathname)) return withSellText(request, env);
    return env.ASSETS.fetch(request);
  }
}
