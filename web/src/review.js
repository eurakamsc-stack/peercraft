// Reviews from website buyers ("Leave a review" on the order page, web/public/shop/index.html).
// A review must be written by the order's author; the node placed website orders for the buyer,
// so the node's postbox (web/deploy/postbox.py, POST /review) writes it after checking the secret
// order code: shipped or file ready, not cancelled, one review per order.
//
//   POST /api/review {code, rating: 1-5, comment} -> {ok} · 404 no such order · 409 {error}
const CODE = /^[0-9a-f]{32,128}$/;
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "POST, OPTIONS" };
const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...cors } });
export const reviewPreflight = () => new Response(null, { headers: cors });

export async function reviewSend(env, request) {
  if (!env.NODE_ORIGIN) return json({ error: "off" }, 503);
  let b; try { b = await request.json(); } catch { return json({ error: "bad request" }, 400); }
  const rating = Number(b && b.rating), comment = typeof (b && b.comment) === "string" ? b.comment.trim() : "";
  if (!b || !CODE.test(b.code || "") || !Number.isInteger(rating) || rating < 1 || rating > 5 || [...comment].length > 2000)
    return json({ error: "bad request" }, 400);
  const res = await fetch(new URL("/review", env.NODE_ORIGIN), {
    method: "POST",
    headers: { "content-type": "application/json", "x-pc-client": request.headers.get("cf-connecting-ip") || "" },
    body: JSON.stringify({ code: b.code, rating, comment }),
  }).catch(() => null);
  if (!res) return json({ error: "node" }, 502);
  const j = await res.json().catch(() => ({}));
  if (res.ok) return json({ ok: true });
  return json({ error: j.error || "node" }, [400, 404, 409, 429].includes(res.status) ? res.status : 502);
}
