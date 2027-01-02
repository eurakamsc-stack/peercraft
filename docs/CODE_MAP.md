# Code map

Where to look for what. Paths are from the repository root. Each file starts with a short
comment that says what it does and why; this page only points you to the right file.

## The big picture

```
Seller's computer                         Always-on PeerCraft node (server)        Browser
┌──────────────────────────┐              ┌──────────────────────────────┐        ┌─────────────────┐
│ Desktop app (Kangaroo)   │  Holochain   │ Holochain conductor           │  HTTP  │ peer-craft.com  │
│  ui/      Svelte app     │◄────────────►│  same hApp, never sleeps      │◄──────►│  Cloudflare     │
│  desktop/ shell patches  │   network    │  hc-http-gw (web_* fns only)  │        │  Worker web/src │
│  hApp: dnas/marketplace  │              │  postbox.py (web messages)    │        │  pages web/public│
└──────────────────────────┘              └──────────────────────────────┘        └─────────────────┘
```

- **The hApp** (`dnas/marketplace`) holds the shared data and the rules every peer checks.
- **The desktop app** is the seller's (and app buyer's) Holochain peer, built with Kangaroo.
- **The node** is one more peer run by PeerCraft so the catalogue stays online when sellers
  are offline, and so browser buyers can order without installing anything.
- **The website** reads the catalogue through the node's HTTP gateway and adds services that
  do not belong on Holochain (card payments, e-mail, search pages, statistics).

## Holochain hApp: `dnas/marketplace/`

Two zomes. **Integrity** = data types and validation rules (changing it changes the DNA hash,
so everyone moves to a new network). **Coordinator** = the functions the app calls (can be
swapped on a running network without changing the DNA).

### Integrity zome: `dnas/marketplace/zomes/integrity/marketplace/src/`

| File | What it defines |
|---|---|
| `lib.rs` | `EntryTypes`, `LinkTypes`, and the `validate` callback that sends every op to the right rule |
| `store.rs` | `Store` (a shop): name, payout settings, payment links, policies, look |
| `product.rs` | `Product` (a listing): prices, options and per-combination prices, stock, shipping |
| `media.rs` | `Media` (photos 6–20, videos) and `OrderFile` (files a buyer sends with an order) |
| `product_file.rs` | `ProductFile`: the digital file, a **private** entry on the seller's own chain |
| `order.rs` | `Order`: who buys what, payment method, sealed address/details, totals; the biggest rule set |
| `order_event.rs` | `OrderEvent`: seller marked an order cancelled or refunded |
| `delivery.rs` | `Delivery`: an encrypted file (or a parcel note) for one order |
| `review.rs` | `Review` (only the order's buyer) and seller replies |
| `message.rs` | `Message`: private buyer–seller text, boxed for the two people |
| `report.rs` | `Report`: a buyer's problem report about an order |
| `note.rs` | `Note`: a small public text attached to anything; room for new features without a new network |
| `rules.rs` | Shared checks: categories, Ethereum addresses, prices, sizes |
| `agent_to_orders.rs` | Link rules for an agent's orders |

### Coordinator zome: `dnas/marketplace/zomes/coordinator/marketplace/src/`

| File | Functions the app calls |
|---|---|
| `store.rs`, `all_stores.rs` | Create, update, delete a shop; list all shops |
| `product.rs`, `all_products.rs` | Create, update, delete listings and their media; list the catalogue |
| `order.rs` | `place_order` (fills prices, discounts, shipping from the shop as it is now), order marks/events |
| `my_orders.rs` | The orders I placed |
| `sales.rs` | Seller side: product files, `deliver_order` (encryption), shipping, parcels, reading sealed details |
| `delivery.rs` | Reading deliveries for an order |
| `review.rs` | Reviews and seller replies |
| `message.rs` | `send_message`, `get_my_messages` (decrypts) |
| `report.rs` | Problem reports; the node's hidden-shop list |
| `note.rs` | `add_note`, `get_notes`, `delete_note`, `web_notes` |
| `web.rs` | Read-only `web_*` functions for the website (plain JSON through the HTTP gateway) |
| `web_checkout.rs` | Buying in a browser: the node places the order for the buyer, who keeps a secret order code |
| `lib.rs` | `init`, `post_commit` signals |

Tests: `dnas/marketplace/zomes/coordinator/marketplace/tests/marketplace.rs` (Sweettest, two
agents). Run with `cargo test` after `npm run build:happ`.

### Encryption in one place

- **Messages, delivery address, order details**: `ed_25519_x_salsa20_poly1305_encrypt` (boxed for buyer and seller).
- **Digital files**: encrypted inside the zome with XChaCha20-Poly1305 (`sales.rs`); only the
  32-byte key is boxed for the buyer, because keystore requests are capped near 8 KiB.
- **Files over 3 MB**: cut into parts, each with its own key (`ui/src/lib/parts.ts`).

## Desktop app

| Path | What |
|---|---|
| `ui/src/App.svelte` | App shell: tabs, start-up (carry-over, shop move, vacation answers) |
| `ui/src/lib/api.ts` | **All zome calls and the TypeScript types of every entry.** Start here for app ↔ hApp |
| `ui/src/views/MyShop.svelte` | Seller's shop manager and listing form (the largest screen) |
| `ui/src/views/Sales.svelte`, `Orders.svelte` | Seller's sales / buyer's orders |
| `ui/src/views/Messages.svelte` | Inbox |
| `ui/src/views/ShopPage.svelte`, `ProductPage.svelte`, `Discover.svelte`, `Cart.svelte` | Buying in the app |
| `ui/src/views/Settings.svelte` | Settings and the pages it opens (helpers, backup, payments, tax…) |
| `ui/src/lib/i18n*.ts` | UI texts in every language (`i18n.ts` merges the others) |
| `desktop/kangaroo-patch.mjs` | Patches a fresh Kangaroo checkout at build time (engine version, network modes, the files below) |
| `desktop/pc-network.ts` | Internet / host local network / join local network |
| `desktop/pc-carry.ts`, `ui/src/lib/carry.ts`, `ui/src/lib/backup.ts` | Carrying a shop over to a new big version; backups |
| `ui/src/lib/peers.ts` | "About N computers keep PeerCraft running" (read from the meeting point) |
| `ui/src/lib/vault.ts`, `web/src/vault.js` | The locked recovery copy and its recovery key |
| `desktop/pc-keys.ts`, `ui/src/lib/samekey.ts`, `ui/src/views/MovedAway.svelte` | The SAME shop on another computer with the recovery key (Holochain's `restore_from_dht`); the computer before stops. One key must never write on two computers |
| `desktop/pc-engine.ts` | Safe Holochain engine updates |
| `desktop/pc-update.ts` | Notice when a new big version exists (Kangaroo will not offer it) |
| `desktop/pc-farewell.ts`, `desktop/farewell-patch.mjs` | Removing the app (Windows uninstaller, Linux .deb) hides the shop on the website; never on an update |
| `desktop/pc-ai.ts`, `mcp/server.mjs`, `ui/src/lib/ai-bridge.ts` | Optional: the seller's own AI app edits listings (no orders, money or deleting) |
| `.github/workflows/desktop.yaml` | Builds installers; `APP_VERSION` lives here |
| `.github/workflows/desktop-test.yaml`, `desktop/test-patch.mjs` | "PeerCraft Test" from the `staging` branch: separate app, network and site (docs/STAGING.md) |

### Features by file (app)

| Feature | Files |
|---|---|
| Two people run one shop | `ui/src/lib/team.ts`, `views/Team.svelte`, `views/Helping.svelte` |
| Messages from website buyers | `ui/src/lib/webinbox.ts`, `views/WebMessages.svelte` |
| Orders, favourites and messages of a website buyer | `renderOrders`, `renderFavs` in `web/public/shop/index.html`, `web/public/shop/ask.js` (two columns) |
| A listing card in lists of the app (Discover, favourites) | `ui/src/views/BrowseCard.svelte` |
| Search/category cards, similar items, saved for later, cart steps on the website | `bcard`, `similarTo`, `laterHtml`, `cartGroupHtml` in `web/public/shop/index.html`, `web/public/shop/browse.css` |
| The listing page on the website (side pictures, item reviews, shop card, open details) | `renderProduct`, `shopCard`, `itemReviews` in `web/public/shop/index.html`, `web/public/shop/itempage.css` |
| Parcel slips (one or several at once, one page per parcel) | `printSlips` in `ui/src/lib/slip.ts`, `slipOf`/`printAll` in `ui/src/views/Sales.svelte` |
| Questions and answers of a shop, date of its announcement, order of reviews (kept in the shop's `more`) | `ui/src/lib/shopfaq.ts`, `ShopFaqEdit.svelte`; website: `faqOf`, `revOrder` |
| The shop page on the website (one long page: banner, name band, bar that stays on top, items, announcement, reviews, about, policies; follow a shop) | `renderShop`, `spSpy` in `web/public/shop/index.html`, `web/public/shop/shoppage.css` |
| Trust signs on a shop (replies within a day, ships on time), measured by the seller's app and left as a `shop-trust` note | `ui/src/lib/trust.ts`, `trustSigns` in `web/public/shop/index.html` |
| Buyers ask to cancel or return (a locked message shown on the order; counts only from the order's own buyer or with the order's e-mail) | `ui/src/lib/orderask.ts`, `lib/paid.ts`, `want` in `web/public/shop/ask.js` |
| Prices, discounts, sets, shipping sums | `ui/src/lib/quote.ts` → `web/public/shop/price.js` (shared with the site) |
| Options, per-choice prices, ready lists | `lib/choices.ts`, `lib/optlists.ts`, `views/ChoiceTable.svelte`, `views/OptLists.svelte` |
| Personalization, buyer files | `lib/pers.ts`, `lib/orderdetails.ts`, `lib/filebox.ts` |
| Categories, subcategories, details | `lib/subcats.ts`, `lib/attrs.ts` (lists in `web/public/*.json`) |
| Import from other shops, "Complete my listings" | `lib/importer.ts`, `lib/gaps.ts`, `views/ImportProducts.svelte`, `views/Gaps.svelte` |
| First-run setup (shop, getting paid, shipping, then first listing) | `lib/setup.ts`, `views/Setup.svelte` (shown from `views/Dashboard.svelte`; waits for `carryDone` in `lib/carry.ts`) |
| "Can we write to you if you need help?" (optional e-mail on the setup intro) | `views/Setup.svelte` → `web/src/helpme.js` (`/api/helpme`, D1 table `helpme`), owner panel tab "Yardım isteyenler" |
| Extra listing facts kept in `more` | `lib/more.ts` |
| Card payments | `lib/stripeconnect.ts` (Stripe Connect), `lib/iyzico.ts` (Türkiye), `lib/settings.ts` + `lib/eth.ts` (HOT) |
| Shop look, stats, sale on listings | `lib/look.ts`, `lib/shopstats.ts`, `lib/itemsale.ts` |
| Moving a shop to a new computer | `lib/movekey.ts` → `web/src/shopmove.js` |
| One name, one shop | `lib/shopname.ts` |
| Close my shop; shop hidden when the app is removed, back when reopened | `lib/away.ts`, `views/CloseShop.svelte` → `web/src/away.js` |
| Blocking, free listings, gift cards | `lib/block.ts`, `lib/free.ts`, `lib/giftcards.ts` |

## Website: `web/`

| Path | What |
|---|---|
| `web/src/worker.js` | Cloudflare Worker entry: routes every `/api/*` path to the files below, forwards `/gw/*` to the node |
| `web/src/testsite.js` | Test site only (`TEST_SITE` "1", wrangler env `test`): noindex, TEST bar |
| `web/src/sell.js`, `web/src/sell-doors.js` | Shop in the browser: `/sell/*` to the seller service, sign-in code e-mails, the two doors on `/start/`, which shops pay the browser price. Open on the test site; on the real site closed until `SELL_OPEN` is "1" |
| `web/src/safeheaders.js` | Security headers on everything the Worker makes itself (the site's files get theirs from `web/public/_headers`) |
| `web/tools/build_sell.sh`, `web/src/testsite.js` `sellPage` | Test site only: the browser panel's screens are built and deployed with the site, so changes on `staging` show at once (`docs/STAGING.md`) |
| `web/public/sell-legal.js` | Terms, privacy and pricing text for browser shops (EN/TR/FR). The Worker adds it to those three pages only while browser shops are open |
| `web/deploy/sellers/` | Test node (`SELLER_HOST=1`), and `sellers` in `server/docker-compose.yml` for the real site (off): sellers run their shop from the browser at `/sell/`; own conductors ("rooms", ≤40 sellers each), e-mail code sign-in |
| `ui/src/lib/webseller.ts`, `views/SellSignIn.svelte`, `views/BrowserShop.svelte` | Browser build of the app (`VITE_TARGET=web`): calls go to the seller service instead of a local conductor |
| `followOldShop` in `ui/src/lib/carry.ts`, `shopCarry` in `web/src/shopmove.js` | After a full backup made a new shop (browser shop taken to the app, new computer): once the old shop is closed, its links, card payments and order e-mails move to the new one. Website conversations of the old shop stay readable (`oldShops`, `webinbox.ts`) |
| `ui/src/lib/bytes.ts` | base64 for whole-shop copies; `Uint8Array.from(atob(s), …)` crashes the window above about 100 MB |
| `ownerBrowser` in `web/src/sell.js` | Owner page list of browser sign-ups, with or without a shop (`GET accounts` of the seller service) |
| `pauseShop` in `web/src/away.js`, `POST pause` of the seller service | Owner page: stops or reopens a browser account by hand. Data and backups stay; the seller can't undo it. Nothing stops a shop by itself |
| `addOldReviews`, `addOldRatings`, `carriedSales` in `web/src/shopmove.js`, `itemsFrom` in `ui/src/lib/api.ts` | After a proven move on the same network, the reviews and sales of the old shop are shown with the new one. They are read where the buyers signed them, never copied (KV `itemfrom`) |
| `shared`, `askAgain` in `ui/src/lib/api.ts`; `list_links` in coordinator `catalogue.rs` | A computer answers only a few network questions at a time (`incoming_request_concurrency_limit`) and ignores the rest: same question once, few at a time, asked again. Before this, "Opening your shop" could stay for minutes on a first start |
| `followNetwork`, `POST old`, `olddone`, `hist` in `web/deploy/sellers/server.mjs`; `ui/src/lib/webcarry.ts` | Browser shops after a big update (new network): the seller's installation on the earlier network stays in the room, switched off; when they open the panel, shop, listings, past orders, messages and reviews come from there. Kept 90 days more. Two connections run at once then, so `lib/api.ts` may hold no answers outside `api()` |
| `syncSettings` in `ui/src/lib/webseller.ts`, `ui/src/main.ts` | The seller's own settings (and the shop's secret) follow the account to any computer; the app is loaded only after they arrive. Nothing may replace `localStorage.setItem` itself (toast.ts) |
| `web/public/shop/index.html` | The browser shop: catalogue, basket, checkout, order page |
| `web/public/shop/price.js` | Price sums shared with the app |
| `web/public/shop/search.js` | Product search (every word, typing mistakes, best match first), shared with the app through `ui/src/lib/search.ts`. Test: `node web/tools/search-tests/search.mjs` |
| `web/src/stripeconnect.js` | Card checkout on the shop's own Stripe account (money goes straight to the shop) |
| `web/src/nodelist.js` | The whole list of listings: the node says what changed (`web_list_state`), only that is read (`web_products`). Older nodes: `web_list_products`, newest 200 only. Test: `node web/tools/list-tests/nodelist.mjs` |
| `web/public/shop/extra.js` | Small parts of the browser shop (`PCX`): how an item was made, favourite lists and price drops, estimated arrival, receipt to print, sellers' countries. The same in the app: `ui/src/views/MadeHow.svelte`, `ui/src/lib/favs.ts`, texts `ui/src/lib/i18n-gap.ts`. |
| `web/public/brand/` | The Peer Craft logo, the one place for the site and the app: transparent, square on black, and a PNG for e-mails. `ui/public/icon.png`, `mcp/icon.png` and `web/public/img/og.jpg` are pictures made from it. |
| `web/tools/list-tests/words.mjs` | Searched words in a seller's statistics (`web/src/shopstats.js`, kind `word`): counted, without anything that could be about a person. |
| `web/src/seo.js` | Real addresses and pages for search engines |
| `web/src/guard.js`, `web/src/guardwords.js` | Safety check: what the site shows and what waits for a person |
| `web/src/away.js` | Shops whose seller removed the app or closed the shop: hidden (not deleted), back when the app opens again. One row per shop in D1 `away`. Test: `node web/tools/away-tests/away.mjs` |
| `web/src/ask.js`, `web/deploy/postbox.py` | "Ask the seller": sealed envelopes carried to the shop |
| `web/src/review.js`, `web/src/orderfile.js`, `web/src/orderlimit.js`, `web/src/orderref.js` | Website reviews, buyer files, per-visitor order limit, order reference |
| `web/src/link.js`, `web/src/ai.js` | Filling a listing from the seller's own website, or from photos |
| `web/src/mail.js`, `web/src/downloads.js`, `web/src/restock.js` | E-mails |
| `web/src/shoplook.js`, `shopstats.js`, `visits.js`, `itemsale.js`, `giftcard.js`, `founders.js`, `feed.js`, `fx.js`, `ideas.js`, `members.js`, `overview.js` | Site-side shop extras and owner page data |
| `web/src/problems.js` | Order problems buyers report (`web_reports` on the node, no buyer details), copied hourly into D1 `problems` with the owner's status; one e-mail to the owner for new ones; `/api/owner/problems` ("Sipariş sorunları"). Test: `node web/tools/problems-tests/problems.mjs` |
| `web/src/contact.js` | "Contact us" form (`/contact/`): stores messages in D1 `contact` (no e-mail is sent; the panel's reply link opens the owner's own mail program), owner list `/api/owner/contact` ("Bize yazanlar"). Test: `node web/tools/contact-tests/contact.mjs` |
| `web/public/owner/` | The owner page |
| `web/public/_headers` | Security headers for the static pages (no framing by other sites); Worker-made pages do not get them |
| `web/tools/*.py` | Generators for static pages and lists (menu, FAQ, terms, categories, details). Edit the generator, not the output |
| `web/deploy/` | The always-on node: Docker files, conductor config, gateway, `README.md` with setup steps |
| `web/deploy/swap-coordinators/` | Replaces the coordinator zome on the node without a new network |

`aillogroup/` is a separate company website and not part of PeerCraft.

## Rules that are easy to miss

- **Integrity changes = new network.** Before adding a field, see if it fits the `more` JSON
  text (shops, listings, orders) or a `Note`. New categories only need the app and site lists.
- **Version bumps.** Change zome code → bump the minor `APP_VERSION`; the node's
  `NETWORK_SEED` is `PeerCraft-<breaking>` and must match the desktop app.
- **Hidden messages.** Messages starting with `\u2063pcteam:` are app-to-app (helpers) and must
  stay out of the inbox, notifications and automatic answers. Every helper request type has a
  rights check in the owner's app (`team.ts`).
- **Never log order addresses** or buyer details. The node's access logging stays off.
- **Settings from a backup.** `restoreSettings` (`ui/src/lib/backup.ts`) takes only the names its
  `Trust` level allows: a plain file gives harmless settings, a password-locked backup or recovery
  copy a little more, and only this computer's own carry-over file everything. A new setting that
  holds a secret or a right belongs in `LOCAL_SKIP` and `NEVER` there. The recovery key is never
  put in a copy.
- **Big version names.** History and carry files use Kangaroo's rule (`0.9`, then `1`, `2`...):
  `bigOf` in `desktop/pc-history.ts` and `ui/src/lib/history.ts`, `breaking` in `ui/src/lib/update.ts`.

## Known weak spots

- The website and browser checkout go through PeerCraft's node; the node is the author of
  browser orders.
- Card, PayPal and iyzico payments happen outside Holochain; the app records what was paid.
- The seller's app must be open to deliver digital files and answer helper requests.
- A breaking release starts a new network. Shops and listings are carried over by the app;
  carrying orders, reviews and messages is being prepared but is not released yet.
- `all_products` and `all_stores` hang off one anchor each, a hot spot at large scale.
- Encrypted data is stored on other peers' machines (they cannot read it).
