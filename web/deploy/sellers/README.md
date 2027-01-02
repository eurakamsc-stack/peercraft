# Browser sellers (test site now; built for the real site, closed until the owner opens it)

Sellers who do not want to install the app can run their shop from the browser at
`/sell/`. Each browser seller still has their own Holochain agent on the same PeerCraft
network; this service keeps that agent for them and forwards the app's calls to it.
The seller can move their shop to the desktop app at any time (backup + restore, which moves
the shop; see `ui/src/views/Backup.svelte`) and then close the browser shop.

* `server.mjs`: HTTP on `SELLER_PORT` (8095): e-mail code sign-in, change of e-mail (a code to the old and one to the new address), `/sell/api/*`, and the
  browser build of the app (`ui/`, built with `VITE_TARGET=web`).
* `rooms.mjs`: the service runs its own Holochain conductors ("rooms"), at most 40 sellers
  each, and never adds sellers to the node's own conductor.
* `start.sh`: started by `entrypoint.sh` when `SELLER_HOST=1` (test node, `docs/STAGING.md`).
* `test.mjs`: `node test.mjs [sellers]` against a running service.

Settings (environment): `HAPP_PATH`, `NETWORK_SEED`, `BOOTSTRAP_URL`, `RELAY_URL`,
`CONDUCTOR_PASSPHRASE`, `HOLOCHAIN_BIN`, `SELLER_DATA` (/data/sellers), `SELLER_MAX`,
`SELLER_ROOM_SIZE`, `SELLER_SHOW_CODE=1` (test: the sign-in code is shown on screen instead
of e-mailed), `SELLER_VIA_SITE=1` (real site: the sign-in code is handed to the website's Worker,
which e-mails it; `web/src/sell.js`), `SELLER_NEW_CODES_DAY` (40), `SELLER_ORIGINS`.

## Opening it on the real site (only with the owner's yes)

1. Terms, privacy and pricing text: approved Jan 2, 2027, shown by themselves with step 4
   (`web/public/sell-legal.js`). The three Stripe payment links
   ($9.99, $14.99, $24.99) in `MEMBER_LINK_WEB_100`, `_500`, `_1000` (until then: "payment opens soon").
2. Server memory: one room needs about 1 GB free. The 4 GB server also runs the real and the test node.
3. `web/deploy/server/docker-compose.yml`: take `profiles` off the `sellers` service and add
   `sellers` to `web`'s `depends_on` (the hourly updater then starts it).
4. Check `https://peer-craft.com/sell/` is still closed (404), then set `SELL_OPEN` to "1" in
   `web/wrangler.jsonc`. That opens `/sell/` and shows the two doors on `/start/`.
Closing again: `SELL_OPEN` "0". Sellers' keys stay in the `sellers-data` volume: never delete it.

Local run: build the UI (`cd ui && VITE_TARGET=web npx vite build`), link `ui/dist-web` here
as `ui`, start a local bootstrap server, then
`HOLOCHAIN_BIN=… BOOTSTRAP_URL=http://127.0.0.1:<port> SELLER_INSECURE=1 SELLER_SHOW_CODE=1 SELLER_DATA=/tmp/sellers HAPP_PATH=… NETWORK_SEED=local node server.mjs`.

The node image builds the browser UI from `ui/` (`VITE_TARGET=web`). A change under `ui/` alone
does not start `node-image.yaml`: note it below (or run the workflow by hand) to ship it.

- Dec 30: wider new-listing questions with a "Buyers will see" side panel, "Preview your shop"
  on the dashboard and listings, website links go to the site the panel runs on, browser price
  ($9.99 up to 100 listings, $14.99 up to 500, $24.99 up to 1,000; examples) on the web showcase card.
- Dec 30: the left menu fills the window height again in the browser version (the 88% zoom shrank 100vh).
- Dec 30: the browser panel keeps answers to "get_" calls for a minute (cleared by any change or new event) and shows a loading bar.
- Dec 30: the seller service shares public reads (shop and listing lists) between browser sellers for 30 s and keeps the lists warm.
- Lists ask for `get_latest_product_light`: the listing with small, marked copies of its photos (made with sharp). A marked photo is not valid for the network, so the app (`ui/src/lib/api.ts` `unlight`) puts the real photos back before any save.
- `POST /sell/api/pause {id, on}` (owner page, only through the website's Worker) pauses or reopens one account: a paused seller can finish orders, answer messages and take a backup, but can't add a shop or a listing.
- Dec 31: the test node takes a new image every 5 minutes (updater-test in web/deploy/server); the real node stays hourly.
- Dec 31: new Shop Manager home and dark menu (#101, #102) go into the test node image.
- Dec 31: light listings are kept ready on the server for an hour (refreshed after 2 min, dropped at once on a change made here) and read 40 at a time.
- Dec 31: header marketplace search hidden on Shop Manager pages (left menu search stays).
- Dec 31: Listings bulk menu: "Change price" takes a new price, the % sale is "Add promotion" (#106) go into the test node image.
- Dec 31: no language menu in the header; language comes from the browser, chosen in Settings > Options (and the site footer).
- Dec 31: French for the whole seller panel (browser language fr-* opens it in French; also in Settings > Options) goes into the test node image.
- Jan 2, 2027: after a big update (new network) a browser shop comes over by itself: shop, listings, past orders, messages and reviews (see `docs/CODE_MAP.md`). Try it locally by stopping the service and starting it with another `NETWORK_SEED`.
