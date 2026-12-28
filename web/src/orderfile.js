// Files buyers send with a web order (a photo to print, a logo). The browser locks the file with
// its own key before sending (sendFile in shop/index.html); the key reaches the seller inside the
// order's sealed details, so what is kept here can't be opened by the site.
//   POST /api/orderfile?p=<listing> (body: nonce + locked file) -> {id}   KV "bf:<id>", kept 2 days,
//                                    then 180 days once an order for that listing names it
//   GET  /api/orderfile/<id>                         -> the locked file (the seller's app opens it)
const MAX = 3_000_000 + 28; // file + 12-byte nonce + 16-byte seal
const KEEP = 180 * 86400; // once an order names the file
const WAIT = 2 * 86400; // until then
const PER_DAY = 20; // files per visitor (IP) a day
const ID = /^[A-Za-z0-9_-]{20,120}$/;
const cors = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, OPTIONS" };
const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...cors } });
// A personalization box that asks for a file ends with [PHOTO] (persOf in shop/index.html).
const asksFile = p => !!p && [p.personalization, ...((p.extra_personalization || []).map(x => x && x.prompt))]
  .some(x => typeof x === "string" && /\[PHOTO\]$/.test(x.trim()));

// POST /api/orderfile?p=<listing>: only for a listing the site shows that asks for a file.
// The file is kept for WAIT; the order that names it keeps it for KEEP (keepOrderFiles).
export async function saveOrderFile(env, request, product) {
  if (!env.MEMBERS) return json({ error: "off" }, 503);
  if (Number(request.headers.get("content-length") || 0) > MAX) return json({ error: "too large" }, 413);
  const pid = new URL(request.url).searchParams.get("p") || "";
  if (!ID.test(pid)) return json({ error: "bad request" }, 400);
  const rk = "rl:bf:" + (request.headers.get("cf-connecting-ip") || ""), n = Number(await env.MEMBERS.get(rk)) || 0;
  if (n >= PER_DAY) return json({ error: "slow" }, 429);
  const page = await product(pid).catch(() => null);
  if (!asksFile(page && page.product)) return json({ error: "this listing takes no files" }, 403);
  const body = await request.arrayBuffer();
  if (body.byteLength < 29 || body.byteLength > MAX) return json({ error: "too large" }, 413);
  await env.MEMBERS.put(rk, String(n + 1), { expirationTtl: 86400 });
  const id = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, "0")).join("");
  await env.MEMBERS.put("bf:" + id, body, { expirationTtl: WAIT, metadata: { p: pid } });
  return json({ id });
}

/** After a website order went through: the files it names (for the same listing) are kept for KEEP. */
export async function keepOrderFiles(env, input) {
  if (!env.MEMBERS || !input || !ID.test(input.product_id || "") || typeof input.details !== "string" || !input.details) return;
  let d; try { d = JSON.parse(input.details); } catch { return; }
  const ids = [...new Set((Array.isArray(d && d.f) ? d.f : []).map(x => x && x.w).filter(w => /^[0-9a-f]{32}$/.test(w || "")))].slice(0, 10);
  for (const id of ids) {
    const { value, metadata } = await env.MEMBERS.getWithMetadata("bf:" + id, { type: "arrayBuffer" });
    if (!value || !metadata || metadata.p !== input.product_id || metadata.kept) continue;
    await env.MEMBERS.put("bf:" + id, value, { expirationTtl: KEEP, metadata: { p: input.product_id, kept: 1 } });
  }
}

export async function getOrderFile(env, id) {
  const v = /^[0-9a-f]{32}$/.test(id) && env.MEMBERS ? await env.MEMBERS.get("bf:" + id, { type: "arrayBuffer" }) : null;
  if (!v) return json({ error: "not found" }, 404);
  return new Response(v, { headers: { "content-type": "application/octet-stream", "content-disposition": "attachment", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; sandbox", "cache-control": "no-store", ...cors } });
}
