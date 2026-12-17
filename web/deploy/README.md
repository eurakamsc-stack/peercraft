# PeerCraft web shop window

Anyone can browse PeerCraft products in a normal browser, without installing
anything. Buying still happens in the desktop app.

```
browser ──> Caddy (HTTPS) ──> /shop/        static page (web/shop)
                          ──> /gw/...        Holochain HTTP Gateway (GET only)
                                               └─> always-on Holochain node (PeerCraft hApp)
```

* The node is a normal PeerCraft peer that never sleeps: it keeps public
  catalogue data online when sellers' computers are off.
* The gateway only allows `web_list_products`, `web_get_product` and
  `web_product_image`. These read public catalogue data; files, orders and
  deliveries are never reachable. Write calls are refused (tested).

## Run on a server (Docker)

1. Copy this folder to the server, put the built `peercraft.happ` in `happ/`
   and the site in `site/` (promo page as `site/index.html`, shop window as
   `site/shop/index.html`).
2. `cp .env.example .env` and edit it (domain, passphrase).
3. Point the domain's DNS A record at the server.
4. `docker compose up -d --build` (the first build compiles Holochain: ~20 min).

`NETWORK_SEED` and `BOOTSTRAP_URL` must match the desktop app, or the node will
be on a different network. The default seed is `PeerCraft-0.1.x` (Kangaroo:
`<productName>-<breaking version>`).

The node could later run on Holo's Edge Node image instead; the gateway and web
page stay the same.
