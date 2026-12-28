# PeerCraft

A peer-to-peer marketplace for handmade goods and digital products, built on
[Holochain](https://www.holochain.org) 0.7 (hdk 0.7.2, hdi 0.8.2, engine 0.7.3 in the app and node).
There is no central database: each shop and its listings are written by the seller's own
app, shared on the Holochain network, and checked by every peer against the same rules.

- **Sellers** use the desktop app (Windows, macOS, Linux, built with Kangaroo) to run their shop:
  physical or digital listings, options and per-choice prices, stock, shipping, discounts,
  messages, reviews, and helpers.
- **Buyers** buy in the same app, or in a normal browser at [peer-craft.com](https://peer-craft.com)
  without installing anything.
- **Payments** go straight to the seller: card (the shop's own Stripe account through Stripe
  Connect, or iyzico in Türkiye), PayPal, pay at pickup, or HOT (ERC-20) in the desktop app.
  PeerCraft never holds the money.

**New here? Read [docs/CODE_MAP.md](docs/CODE_MAP.md)** for where each part lives.

## How it works

| Piece | Where it lives | Who can write it |
|---|---|---|
| Shop (`Store`): name, payment settings, policies | public DHT | the shop owner |
| Listing (`Product`): prices, options, stock, shipping; extra photos/videos as `Media` | public DHT | the shop owner |
| Digital file (`ProductFile`) | **private** entry on the seller's own chain | the seller |
| Order: listing, payment method, totals; address and details sealed for buyer and seller | public DHT (sealed parts unreadable to others) | the buyer (or the node, for browser orders) |
| Delivery: the file encrypted for the buyer, or parcel/tracking | public DHT, linked to the order | the seller |
| Order event: cancelled / refunded | public DHT | the seller |
| Review (stars, text, photos) and the seller's reply | public DHT | the order's buyer; the seller replies |
| Message | public DHT, boxed so only the two people can read it | buyer or seller |
| Report (a problem with an order) | public DHT | the order's buyer |
| Note: small text attached to anything (room for new features) | public DHT | anyone |

Validation rules live in the integrity zome (`dnas/marketplace/zomes/integrity`): owners-only
edits, valid prices and amounts, order totals that match the listing, no buying your own
listing, deliveries only by the seller to the buyer, reviews only by the buyer, size limits.

**Digital delivery.** When an order is paid, the seller's app encrypts the file inside the zome
with a one-use key (XChaCha20-Poly1305) and boxes only that 32-byte key for the buyer's agent
key. Only that buyer can open it.

**The website and the node.** peer-craft.com is a Cloudflare Worker (`web/src`). It reads the
catalogue through an always-on PeerCraft node (`web/deploy`), a normal peer running the same
hApp behind the Holochain HTTP Gateway, which only exposes the read-only `web_*` functions and
browser checkout. For a browser order the node places the order for the buyer; the buyer keeps
a secret order code and the order stores only its hash. Details: `web/deploy/README.md`.

**Networks.** Peers meet through PeerCraft's bootstrap/relay server, or on a local Wi-Fi/LAN
with no internet (one app hosts the meeting point, `desktop/pc-network.ts`).

## Develop

Requirements: Rust with the `wasm32-unknown-unknown` target, Node 22, and the Holochain CLI (`cargo install holochain_cli@0.7.2 --locked`). On Windows use WSL2.

```bash
npm install
npm run build:happ      # compile zomes and pack workdir/peercraft.happ
cargo test              # end-to-end tests with two simulated users
npm start               # 2 local agents with the UI (needs hc-spin, holochain, lair-keystore)
```

## Known limits

- The seller's app must be open to deliver digital files and to answer helpers.
- The website and browser checkout depend on PeerCraft's node.
- Card and PayPal payments are checked outside Holochain; HOT payments are checked over one public Ethereum RPC.
- Digital files up to 20 MB; files over 3 MB are kept in parts (`ui/src/lib/parts.ts`).
- A breaking update starts a new network. Shops, listings and settings move over by themselves;
  past orders, messages and reviews stay behind (carrying them is being prepared, not released).

## Status

Early public versions. Download the app from https://peer-craft.com/download.

- 0.4.0: discount codes, pay at pickup, photos in reviews. New network: shops from 0.3.x must be set up again.
- 0.8.0: 3 options with 70 values each, a price and stock for each combination, 20 photos and 2 videos, paid personalization, files from the buyer. New network: shops and listings move by themselves (open 0.7.27 once before updating, so the site's side moves too); past orders, messages and reviews stay behind.
- 0.9.0: discount codes with a percent, an amount or free shipping, dates, a minimum and a use limit; sales per country and planned sales; "buy together" sets; gift wrap; free shipping from an amount; paid faster shipping; cancelled and refunded marks, several parcels per order; 5 files per digital listing. New network: shops, listings and settings move by themselves; past orders, messages and reviews stay behind, and sellers of digital listings add their files again once.
- 0.9.1 (same network): two people can run one shop (Settings > Helpers, `ui/src/lib/team.ts`): the helper's app asks in hidden messages and the owner's app, while it is open, checks the helper's rights and does it. About tab with a video, workshop photos and team; the part of the cover photo that shows in lists; the seller's own translations; message labels, archive and an automatic answer during vacation; digital files up to 20 MB; "Write it for me" asks short questions so nothing is left out.
- 0.9.2 (same network): "Complete my listings" (`ui/src/lib/gaps.ts`, `Gaps.svelte`) reads the seller's own texts with plain rules and adds the lengths, stone, metal, colour, type, countries and buyer question that a marketplace's file leaves out, after the seller has seen them. Import also reads the seller's own website (`web/src/link.js`: Shopify, WooCommerce, otherwise the sitemap). "Write it for me" is one box (words, pasted text or the link of a product on the seller's own site) and asks only for what is missing. Links to Etsy and other marketplaces are refused: Etsy's API terms (section 5) forbid automated reading of its pages without written permission.
