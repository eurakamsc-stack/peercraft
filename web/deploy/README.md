# PeerCraft web shop window

Anyone can browse and buy PeerCraft products in a normal browser, without
installing anything. In the browser, buyers pay by card or PayPal (the seller's
own payment link); HOT payments stay in the desktop app.

```
browser ──> Caddy (HTTPS) ──> /shop/        static page (web/public/shop)
                          ──> /gw/...        Holochain HTTP Gateway (GET only)
                                               └─> always-on Holochain node (PeerCraft hApp)
```

* The node is a normal PeerCraft peer that never sleeps: it keeps public
  catalogue data online when sellers' computers are off.
* The gateway only allows the `web_*` functions: `web_list_products`,
  `web_get_product`, `web_product_image` (public catalogue) and
  `web_place_order`, `web_order_status`, `web_download` (browser checkout).
* Browser checkout: the node places the order for the buyer. The buyer's
  address and e-mail are encrypted for the seller. The buyer keeps a secret
  order code (link `/shop/#/order/<code>`); the order only stores its hash.
  With the code the buyer sees status and tracking, or downloads the file
  (deliveries are encrypted for the node, which opens them only for the code).
  At most 30 browser orders per 10 minutes are accepted.
* Keep access logging off: order requests carry the buyer's details in the URL.

## Connect it to peer-craft.com

peer-craft.com is served by the Cloudflare Worker `peercraft` (web/src/worker.js).
Give the node its own name, e.g. `node.peer-craft.com` (DNS A record to the
server, *DNS only*, so Caddy can get its certificate), set `SITE_DOMAIN` to it,
then set `NODE_ORIGIN` in web/wrangler.jsonc to `https://node.peer-craft.com`
and push. The Worker then forwards `/gw/*`, `/api-health` and `/dna_hash` to the
node, and peer-craft.com/shop/ shows live products with browser checkout.

## Run on a server (Docker)

1. Copy the `web/` folder to the server and put the built `peercraft.happ` in
   `web/deploy/happ/`. The site (promo page + `/shop/`) is served from
   `web/public/`.
2. `cp .env.example .env` and edit it (domain, passphrase).
3. Point the domain's DNS A record at the server.
4. `docker compose up -d --build` (the first build compiles Holochain: ~20 min).

`NETWORK_SEED` and `BOOTSTRAP_URL` must match the desktop app, or the node will
be on a different network. The default seed is `PeerCraft-0.2.x` (Kangaroo:
`<productName>-<breaking version>`).

The node could later run on Holo's Edge Node image instead; the gateway and web
page stay the same.
