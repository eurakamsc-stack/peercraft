// The same protection for what the Worker makes itself (/shop/p/*, /api/*, /gw/*, /sitemap.xml ...)
// as public/_headers gives the site's files: no other website may show it inside a frame, browsers
// don't guess a file's kind, and links to other sites don't carry the full address. An answer that
// already has its own stricter rule (photos, order files) keeps it.
const RULES = { "x-frame-options": "DENY", "x-content-type-options": "nosniff", "referrer-policy": "strict-origin-when-cross-origin" };
export function safeHeaders(res) {
  if (res.status === 101) return res;
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(RULES)) if (!out.headers.has(k)) out.headers.set(k, v);
  if (!out.headers.has("content-security-policy") && (out.headers.get("content-type") || "").includes("text/html")) out.headers.set("content-security-policy", "frame-ancestors 'none'");
  return out;
}
