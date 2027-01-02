// Messages from website buyers (peer-craft.com "Ask the seller"; see web/public/shop/ask.js).
//
// This app makes a mailbox key pair for the shop and puts the public half on the shop
// (`inbox` in the shop's `more` text). Buyers' browsers lock each message for it; the site's
// node leaves it as a note ("web-msg") about the shop. Answers are notes ("web-reply") that hang
// under the conversation's thread id (an action hash made from the buyer's key), locked for the
// buyer. Nothing here changes the hApp, so no big update is needed.
//
// The secret half lives on this computer only (localStorage) and in shop backups: without it,
// website messages can't be opened. Old keys are kept so earlier messages still open.
import { SITE as SITE_URL } from "./site";
import nacl from "tweetnacl";
import { HASH_TYPE_PREFIX, HoloHashType, dhtLocationFrom32, decodeHashFromBase64, type ActionHash } from "@holochain/client";
import { b64, item, sameHash, type Api, type Item, type Store } from "./api";
import { readShopMore } from "./iyzico";
import { myShop } from "./backup";
import { isBlockedWeb } from "./block";

export const MSG_KIND = "web-msg", REPLY_KIND = "web-reply";
const KEYS = "peercraft.inboxKeys";
const SITE = SITE_URL;
export type InboxKey = { pub: string; sec: string; at: number };
export type WebMsg = { hash: string; at: number; text: string; name: string; email: string; item: { id: string; title: string } | null; order: boolean; mine: boolean };
export type WebThread = { from: string; to: string; thread: ActionHash; threadId: string; msgs: WebMsg[]; name: string; email: string; /** The shop the buyer wrote to. */ shop: ActionHash };

const enc = new TextEncoder(), dec = new TextDecoder();
const toB64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const fromB64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));

export function inboxKeys(): InboxKey[] {
  try { const a = JSON.parse(localStorage.getItem(KEYS) || "[]"); return Array.isArray(a) ? a.filter(k => k && typeof k.pub === "string" && typeof k.sec === "string") : []; } catch { return []; }
}
/** Keys from a backup join the ones here (newest first, no doubles). */
export function addInboxKeys(keys: InboxKey[] | undefined) {
  if (!keys?.length) return;
  const all = [...inboxKeys()];
  for (const k of keys) if (k && typeof k.pub === "string" && typeof k.sec === "string" && !all.some(x => x.pub === k.pub)) all.push(k);
  all.sort((a, b) => b.at - a.at);
  localStorage.setItem(KEYS, JSON.stringify(all.slice(0, 20)));
}
function newKey(): InboxKey {
  const k = nacl.box.keyPair();
  const key = { pub: toB64(k.publicKey), sec: toB64(k.secretKey), at: Date.now() };
  addInboxKeys([key]);
  return key;
}

/** Where the conversation with this buyer's key keeps the shop's answers. */
export function threadOf(buyerPub: string): ActionHash {
  const core = fromB64(buyerPub);
  return new Uint8Array([...HASH_TYPE_PREFIX[HoloHashType.Action], ...core, ...dhtLocationFrom32(core)]);
}

export type InboxState = { state: "noshop" } | { state: "ready"; shop: Item<Store>; key: InboxKey } | { state: "elsewhere"; shop: Item<Store> };

async function putKey(api: Api, shop: Item<Store>, pub: string) {
  const latest = await api.latestStoreRecord(shop.hash);
  const v = (latest ? item<Store>(latest).value : null) ?? shop.value;
  const more = readShopMore(v.more);
  more.inbox = pub;
  await api.updateStore(shop.hash, latest?.signed_action.hashed.hash ?? shop.hash, { ...v, more: JSON.stringify(more) });
}

/** Turns website messages on for my shop (once), or says that another computer holds the key. */
export async function ensureInbox(api: Api): Promise<InboxState> {
  const shop = await myShop(api);
  if (!shop || !sameHash(shop.author, api.me())) return { state: "noshop" };
  const pub = readShopMore(shop.value.more).inbox as string | undefined;
  const mine = inboxKeys();
  const have = pub ? mine.find(k => k.pub === pub) : undefined;
  if (have) return { state: "ready", shop, key: have };
  if (pub) return { state: "elsewhere", shop };
  const key = mine[0] ?? newKey();
  await putKey(api, shop, key.pub);
  return { state: "ready", shop, key };
}
/** Reads website messages on this computer from now on (messages locked for the old key stay where that key is). */
export async function takeOverInbox(api: Api): Promise<InboxState> {
  const shop = await myShop(api);
  if (!shop) return { state: "noshop" };
  const key = newKey();
  await putKey(api, shop, key.pub);
  return { state: "ready", shop, key };
}

function open(n: string, c: string, other: string, sec: string): any {
  try { const m = nacl.box.open(fromB64(c), fromB64(n), fromB64(other), fromB64(sec)); return m ? JSON.parse(dec.decode(m)) : null; } catch { return null; }
}

/** Shops this one came from (a restored backup, carry.ts): their website conversations stay readable here. */
const OLD = "peercraft.oldShops";
export function oldShops(): string[] {
  try { const a = JSON.parse(localStorage.getItem(OLD) || "[]"); return Array.isArray(a) ? a.filter(x => /^uhCkk[A-Za-z0-9_-]{48}$/.test(x)).slice(0, 5) : []; } catch { return []; }
}
export const addOldShop = (id: string) => localStorage.setItem(OLD, JSON.stringify([...new Set([id, ...oldShops()])].slice(0, 5)));

/** Every website conversation of my shop that this computer can open, newest first. */
export async function webThreads(api: Api, shop: ActionHash): Promise<WebThread[]> {
  const keys = inboxKeys();
  if (!keys.length) return [];
  const old = oldShops().filter(id => id !== b64(shop)).map(id => decodeHashFromBase64(id));
  const notes = (await Promise.all([shop, ...old].map((s, i) => api.notesAbout(s, MSG_KIND).then(l => l.map(n => ({ ...n, shop: s }))).catch(e => { if (!i) throw e; return []; })))).flat();
  // The old shop's answers were written with its own key.
  const us = [api.me(), ...(await Promise.all(old.map(s => api.getStore(s).then(x => x?.author).catch(() => undefined)))).filter(x => !!x)];
  const byFrom = new Map<string, WebThread>();
  for (const n of notes) {
    let env: any; try { env = JSON.parse(n.body); } catch { continue; }
    const key = keys.find(k => k.pub === env?.to);
    if (!key || typeof env.from !== "string") continue;
    const p = open(env.n, env.c, env.from, key.sec);
    if (!p || typeof p.text !== "string") continue;
    let t = byFrom.get(env.from);
    if (!t) { const thread = threadOf(env.from); t = { from: env.from, to: env.to, thread, threadId: b64(thread), msgs: [], name: "", email: "", shop: n.shop }; byFrom.set(env.from, t); }
    t.msgs.push({ hash: b64(n.hash), at: n.created_at, text: p.text.slice(0, 2000), name: String(p.name || "").slice(0, 80), email: String(p.email || "").slice(0, 200),
      item: p.item && typeof p.item.id === "string" ? { id: p.item.id, title: String(p.item.title || "").slice(0, 200) } : null, order: !!p.order, mine: false });
  }
  await Promise.all([...byFrom.values()].map(async t => {
    const key = keys.find(k => k.pub === t.to)!;
    const replies = await api.notesAbout(t.thread, REPLY_KIND).catch(() => []);
    for (const r of replies) {
      if (!us.some(a => sameHash(r.author, a))) continue;
      let env: any; try { env = JSON.parse(r.body); } catch { continue; }
      const p = open(env.n, env.c, t.from, key.sec);
      if (p && typeof p.text === "string") t.msgs.push({ hash: b64(r.hash), at: r.created_at, text: p.text, name: "", email: "", item: null, order: false, mine: true });
    }
    t.msgs.sort((a, b) => a.at - b.at);
    const last = [...t.msgs].reverse().find(m => !m.mine);
    t.name = last?.name || ""; t.email = [...t.msgs].reverse().find(m => m.email)?.email || "";
  }));
  // People the seller blocked (lib/block.ts) stay out, also when they write again from a new browser with the same e-mail.
  return [...byFrom.values()].filter(t => !isBlockedWeb(t.from, t.email))
    .sort((a, b) => b.msgs[b.msgs.length - 1].at - a.msgs[a.msgs.length - 1].at);
}

/** Requests to cancel or return an order (see orderask.ts), newest first, without reading the answers. */
export async function webWants(api: Api, shop: ActionHash) {
  const keys = inboxKeys(), out: { kind: "cancel" | "return"; order: string; email: string; text: string; at: number }[] = [];
  if (!keys.length) return out;
  for (const n of await api.notesAbout(shop, MSG_KIND)) {
    let env: any; try { env = JSON.parse(n.body); } catch { continue; }
    const key = keys.find(k => k.pub === env?.to);
    if (!key || typeof env.from !== "string") continue;
    const p = open(env.n, env.c, env.from, key.sec);
    if (!p || (p.want !== "cancel" && p.want !== "return") || typeof p.order_id !== "string") continue;
    const email = String(p.email || "").slice(0, 200);
    if (!isBlockedWeb(env.from, email)) out.push({ kind: p.want, order: p.order_id, email, text: String(p.text || "").split("\n").slice(1).join("\n").trim().slice(0, 2000), at: n.created_at });
  }
  return out;
}

/** Answer a website buyer: locked for their key, then a short "the shop answered" e-mail if they asked for one. */
export async function replyWeb(api: Api, shop: ActionHash, t: WebThread, text: string) {
  const key = inboxKeys().find(k => k.pub === t.to);
  if (!key) throw new Error("This computer does not have the key of this conversation.");
  const n = nacl.randomBytes(24);
  const c = nacl.box(enc.encode(JSON.stringify({ v: 1, text })), n, fromB64(t.from), fromB64(key.sec));
  await api.addNote(t.thread, REPLY_KIND, JSON.stringify({ v: 1, n: toB64(n), c: toB64(c) }));
  fetch(`${SITE}/api/ask/answered`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ store: b64(t.shop ?? shop), thread: t.threadId }) }).catch(() => {});
}


let started: Promise<InboxState> | null = null;
/** For the app's 30-second check: turns website messages on once, then lists the ids of buyers' messages. */
export async function webInbox(api: Api): Promise<string[]> {
  if (!started) started = ensureInbox(api).catch(e => { started = null; throw e; });
  const st = await started;
  if (st.state !== "ready") { if (st.state === "noshop") started = null; return []; }
  return (await webThreads(api, st.shop.hash)).flatMap(t => t.msgs.filter(m => !m.mine).map(m => m.hash));
}
