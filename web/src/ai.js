// "Fill from photo": the seller types what they know (stone, material, size...)
// and adds photos; Claude writes the title, description and tags. The API key
// stays on the server (secret ANTHROPIC_API_KEY), never in the app.
//
// Rules from the owner: a photo cannot tell which stone or metal something is,
// so materials, stones, sizes and weights come ONLY from the seller's words.
// Anything important that is missing comes back as a question.
//
// Limits (vars): AI_PER_SHOP (listings a shop may fill per month, default 30),
// AI_TOTAL (all shops together per month, default 300). Only shops shown on the
// website (trial, paid or free) may use it.
import Anthropic from "./vendor/anthropic.js";
import { loadMembers, statusOf } from "./members.js";

const MODEL = "claude-opus-5-5";
const ID = /^[A-Za-z0-9_-]{20,120}$/;
const LANGS = { en: "English", tr: "Turkish", fr: "French", de: "German", es: "Spanish", it: "Italian", pt: "Portuguese", nl: "Dutch", pl: "Polish", ja: "Japanese" };
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "GET, POST, OPTIONS" };
const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...cors } });
export const aiPreflight = () => new Response(null, { headers: cors });

const month = () => new Date().toISOString().slice(0, 7);
const perShop = env => Number(env.AI_PER_SHOP || 30);
const total = env => Number(env.AI_TOTAL || 300);
async function usage(env) {
  return (env.MEMBERS && (await env.MEMBERS.get("ai:" + month(), { type: "json" }))) || { total: 0, stores: {} };
}

// GET /api/ai/status?store=<id>
export async function aiStatus(env, url) {
  const id = url.searchParams.get("store") || "";
  const u = await usage(env);
  return json({ enabled: !!env.ANTHROPIC_API_KEY, used: u.stores[id] || 0, limit: perShop(env) });
}

const SYSTEM = `You write product listings for PeerCraft, a marketplace where makers sell handmade and digital goods directly to buyers.

You get photos of one item and the seller's own notes. Write a listing that helps buyers find and trust the item.

Facts you may state come from two places only:
- The seller's notes: materials, stones, metals, sizes, weights, techniques, origin, care, what is included. Use them exactly as written.
- What anyone can plainly see in the photos: colours, shapes, style, how the item is arranged.

A photo cannot show what a stone, metal, fabric or other material is, so never name or guess a material, stone, metal, purity, size or weight that the notes do not give. When something a buyer would want to know is missing from the notes (for jewellery: stone, metal, length or size; for clothes: size and fabric; for prints: dimensions), leave it out of the listing and add a short question for the seller instead.

Title: up to 120 characters, the item's name first, then the most searched details, no shouting, no emoji.
Description: warm and plain, 80 to 220 words, short paragraphs, no headings, no hashtags, no prices, no claims about healing or other powers.
Tags: up to 13 search phrases buyers would type, each up to 20 characters, lower case.
Write everything in the language you are asked for.`;

const SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string" },
    description: { type: "string" },
    tags: { type: "array", items: { type: "string" } },
    questions: { type: "array", items: { type: "string" } },
  },
  required: ["title", "description", "tags", "questions"],
  additionalProperties: false,
};

// POST /api/ai/listing {store, facts, photos: [data URL], lang}
export async function aiListing(env, request, ensureStore) {
  if (!env.ANTHROPIC_API_KEY || !env.MEMBERS) return json({ error: "off" }, 503);
  let body;
  try { body = await request.json(); } catch { return json({ error: "bad request" }, 400); }
  const { store, facts = "", photos = [], lang = "en" } = body || {};
  if (!ID.test(store || "")) return json({ error: "bad store" }, 400);
  if (typeof facts !== "string" || facts.trim().length < 3 || facts.length > 3000) return json({ error: "facts" }, 400);
  if (!Array.isArray(photos) || !photos.length || photos.length > 4) return json({ error: "photos" }, 400);
  const images = [];
  for (const p of photos) {
    const m = /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(String(p));
    if (!m || m[2].length > 2_000_000) return json({ error: "photos" }, 400);
    images.push({ type: "image", source: { type: "base64", media_type: m[1], data: m[2] } });
  }
  const members = await loadMembers(env);
  const rec = members.stores[store];
  if (!rec && !(await ensureStore(store))) return json({ error: "unknown shop" }, 404);
  if (statusOf(env, rec).status === "expired") return json({ error: "members only" }, 402);
  const u = await usage(env);
  if ((u.stores[store] || 0) >= perShop(env)) return json({ error: "shop limit", limit: perShop(env) }, 429);
  if (u.total >= total(env)) return json({ error: "busy" }, 429);

  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  let res;
  try {
    res = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      system: SYSTEM,
      messages: [{ role: "user", content: [
        ...images,
        { type: "text", text: `Language: ${LANGS[lang] || "English"}\n\nSeller's notes:\n${facts.trim()}` },
      ] }],
    });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return json({ error: "busy" }, 429);
    if (e instanceof Anthropic.APIError) return json({ error: "ai failed", status: e.status }, 502);
    return json({ error: "ai failed" }, 502);
  }
  if (res.stop_reason === "refusal") return json({ error: "refused" }, 422);
  const text = res.content.filter(b => b.type === "text").map(b => b.text).join("");
  let out;
  try { out = JSON.parse(text); } catch { return json({ error: "ai failed" }, 502); }

  // Count only successful fills.
  const now = await usage(env);
  now.total = (now.total || 0) + 1;
  now.stores[store] = (now.stores[store] || 0) + 1;
  await env.MEMBERS.put("ai:" + month(), JSON.stringify(now), { expirationTtl: 60 * 86400 });

  return json({
    title: String(out.title || "").slice(0, 120),
    description: String(out.description || "").slice(0, 5000),
    tags: (out.tags || []).map(t => String(t).toLowerCase().slice(0, 20)).filter(Boolean).slice(0, 13),
    questions: (out.questions || []).map(String).slice(0, 6),
    used: now.stores[store], limit: perShop(env),
  });
}
