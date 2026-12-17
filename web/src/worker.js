// Serves the static site. Only /cc runs code: it tells the page which country
// the visitor is in, so the page can open in that country's language.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/cc") {
      return new Response(JSON.stringify({ c: request.cf?.country || "" }), {
        headers: { "content-type": "application/json", "cache-control": "no-store" },
      });
    }
    return env.ASSETS.fetch(request);
  },
};
