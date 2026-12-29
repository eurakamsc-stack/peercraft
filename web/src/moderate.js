// PeerCraft 1.0: publishing a hide (or "show again") that the owner signed with the hide key.
// The key never comes here: the owner signs on their own computer (web/tools/moderator-key.html)
// and pastes the result into the owner panel. The network checks the signature (integrity
// moderation.rs), so this only passes the signed text on to the website node.
import { checkOwner } from "./members.js";

const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const REASONS = ["child", "sale", "sexual", "fraud", "law", "other"];

/** The signed result must look exactly like the tool's output: nothing else reaches the node. */
export function signedHide(v) {
  if (!v || typeof v !== "object") return null;
  const { item, act, reason, at, sig } = v;
  if (typeof item !== "string" || !/^uhCkk[A-Za-z0-9_-]{48}$/.test(item)) return null;
  if (act !== "hide" && act !== "show") return null;
  if (!REASONS.includes(reason)) return null;
  if (!Number.isSafeInteger(at) || at <= 0) return null;
  if (typeof sig !== "string" || !/^[A-Za-z0-9_-]{86}$/.test(sig)) return null;
  return { item, act, reason, at, sig };
}

/** GET /api/owner/moderate: the network code to sign for. POST {signed}: publish it.
 *  `node(path)` fetches from the website node; `gw(fn, input)` calls one of its functions. */
export async function ownerModerate(env, request, node, gw) {
  const bad = await checkOwner(env, request);
  if (bad) return bad;
  if (request.method === "GET") {
    const dna = await node("/dna_hash").catch(() => "");
    return dna ? json({ dna }) : json({ error: "Sunucuya ulaşılamadı." }, 502);
  }
  if (request.method !== "POST") return json({ error: "method" }, 405);
  const body = await request.json().catch(() => null);
  let raw = body && body.signed;
  if (typeof raw === "string") { try { raw = JSON.parse(raw); } catch { raw = null; } }
  const s = signedHide(raw);
  if (!s) return json({ error: "Bu, gizleme anahtarı sayfasının verdiği sonuç gibi görünmüyor." }, 400);
  const r = await gw("web_moderate", s);
  if (!r.ok) return json({ error: /signature|moderator/i.test(r.text) ? "Ağ imzayı kabul etmedi (yanlış anahtar ya da başka bir ağın kodu)." : "Ağ bunu kabul etmedi: " + r.text.slice(0, 200) }, 422);
  return json({ ok: true, act: s.act, item: s.item });
}
