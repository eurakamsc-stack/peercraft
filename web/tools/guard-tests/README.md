# Safety check tests (website guard)

Harmless stand-ins only: "BADPHOTO" is a fake photo that the mock AI flags, and the words are
plain text. Nothing here talks to the real site or the AI.

- `node words.mjs`: the tricky spellings that must wait for a person, and ordinary goods that must not.
- `node attack.mjs`: an attacker's tries on a local copy (new listings, edits after approval,
  swapped photos, hidden fields, reviews, logo, banner, videos, a flood of listings, reports).
  It prints how many tries were stopped and which got through. Pass another list file to use it.

## Safety state and node gate (Dec 28)

- `node state.mjs`: owner decisions and reports survive a check that runs at the same time; one
  child-abuse report hides the listing, a second listing reported by someone else hides the shop;
  decisions are kept when KV writes run out (D1 copy); AI down = new listings wait off-site and
  reach the owner after 6 hours; long descriptions are read by the AI to the end.
- `node gate.mjs`: only known gateway functions pass `/gw`, the node password (derived from
  OWNER_KEY) is sent, `/api/guard/nodehash` gives its bcrypt hash, visitor forms have a per-minute
  and per-day brake. Both need Node 22 (`node:sqlite` stands in for D1).

## Second look (Dec 29)

- `node second.mjs`: when the AI names "child" or "sexual" for a photo, a second, narrower question
  asks what can be seen (nudity, underwear/swimwear, sexual pose, young person, sexual text). A
  dressed child wearing a necklace and a model's neckline go up; nudity, a sexual pose or text, a
  young person in underwear or swimwear, no answer or an unclear answer still wait (child findings
  still hide the shop and send the urgent mail).

## AI share for re-checks (Dec 29)

- `node budget.mjs`: re-checks of listings already on the site use at most `GUARD_AI_BG_DAY`
  (default 60) AI calls a day, so a new listing always finds AI left; the next day they go on.
  A new listing held "in check" for 15 minutes is on the owner's list (was 1 hour).

## Deleted listings and the owner's yes (Dec 29)

`node gone.mjs`: a listing the seller deletes leaves the site at once (the app tells the site, kept 1 h until the network has caught up); another shop cannot remove or change it. `state.mjs` now mocks the node's real `web_get_product` answer (`{ product, cover_image, reviews }`).

`node shoplimit.mjs`: sellers' own saves (shop look, "shows at once" changes, details, sales, closing and reopening) have a daily number per shop (`shopLimited` in `src/budget.js`), so one shop cannot use up the day's KV writes; the shop-key check still answers when its copy of the key cannot be kept.
