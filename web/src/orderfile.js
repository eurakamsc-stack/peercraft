// Files buyers send with a web order (a photo to print, a logo). The browser locks the file with
// its own key before sending (sendFile in shop/index.html); the key reaches the seller inside the
// order's sealed details, so what is kept here can't be opened by the site.
//   POST /api/orderfile  (body: nonce + locked file) -> {id}   KV "bf:<id>", kept 180 days
//   GET  /api/orderfile/<id>                         -> the locked file (the seller's app opens it)
const MAX = 3_000_000 + 28; // file + 12-byte nonce + 16-byte seal
const KEEP = 180 * 86400;
const PER_DAY = 20; // files per visitor (IP) a day
const cors = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, OPTIONS" };
const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...cors } });

export async function saveOrderFile(env, request) {
  if (!env.MEMBERS) return json({ error: "off" }, 503);
  if (Number(request.headers.get("content-length") || 0) > MAX) return json({ error: "too large" }, 413);
  const rk = "rl:bf:" + (request.headers.get("cf-connecting-ip") || ""), n = Number(await env.MEMBERS.get(rk)) || 0;
  if (n >= PER_DAY) return json({ error: "slow" }, 429);
  const body = await request.arrayBuffer();
  if (body.byteLength < 29 || body.byteLength > MAX) return json({ error: "too large" }, 413);
  await env.MEMBERS.put(rk, String(n + 1), { expirationTtl: 86400 });
  const id = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, "0")).join("");
  await env.MEMBERS.put("bf:" + id, body, { expirationTtl: KEEP });
  return json({ id });
}

export async function getOrderFile(env, id) {
  const v = /^[0-9a-f]{32}$/.test(id) && env.MEMBERS ? await env.MEMBERS.get("bf:" + id, { type: "arrayBuffer" }) : null;
  if (!v) return json({ error: "not found" }, 404);
  return new Response(v, { headers: { "content-type": "application/octet-stream", "content-disposition": "attachment", "x-content-type-options": "nosniff", "cache-control": "no-store", ...cors } });
}
