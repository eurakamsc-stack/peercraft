# PeerCraft

A peer-to-peer marketplace for digital products (templates, e-books, music, fonts, printable art, courses), built on [Holochain](https://www.holochain.org) 0.7.

Each seller's shop and products live on the seller's own device. Buyers pay in **HOT** (ERC-20 on Ethereum) straight to the seller's wallet. When the seller's app sees the payment on chain, it encrypts the file for that buyer's key and publishes it; only that buyer can open it.

## How it works

| Piece | Where it lives | Who can write it |
|---|---|---|
| Store (name, description, payout wallet, logo) | public DHT | the store owner |
| Product (title, price in HOT, category, cover) | public DHT | the store owner |
| Product file | **private** entry on the seller's own chain | the seller |
| Order (product, price, buyer wallet, tx hash) | public DHT, linked to buyer and seller | the buyer |
| Delivery (file encrypted for the buyer) | public DHT, linked to the order | the seller |
| Review (1 to 5 stars + text) | public DHT | only the order's buyer |

Validation rules (integrity zome, `dnas/marketplace/zomes/integrity`) enforce: owners-only edits, valid Ethereum addresses and tx hashes, positive prices, known categories, order price equals product price, no buying your own product, deliveries only by the seller and only to the buyer, reviews only by the buyer.

Payment flow:

1. Buyer sends the exact HOT amount to the shop's payout wallet (MetaMask in a browser, or any wallet) and pastes the transaction ID.
2. The order is written to Holochain.
3. The seller's app (Sales tab) checks the transaction receipt over a public Ethereum RPC: a HOT `Transfer` from the buyer's wallet to the shop wallet of at least the price. A transaction can only pay for the first order that uses it.
4. If it checks out, `deliver_order` encrypts the file (`ed_25519_x_salsa20_poly1305_encrypt`) for the buyer. The buyer clicks Download.

Payment network, token contract and RPC can be changed in **Payment settings** (for example, the Sepolia test network).

## Develop

Requirements: Rust with the `wasm32-unknown-unknown` target, Node 22, and the Holochain CLI (`cargo install holochain_cli@0.7.2 --locked`). On Windows use WSL2.

```bash
npm install
npm run build:happ      # compile zomes and pack workdir/peercraft.happ
cargo test              # end-to-end tests with two simulated users
npm start               # 2 local agents with the UI (needs hc-spin, holochain, lair-keystore)
```

## Known limits of this first version

- Files of digital listings up to 20 MB; those over 3 MB (one Holochain entry) are kept in parts (`ui/src/lib/parts.ts`).
- The seller's app must be open to confirm payments and deliver.
- Payment checking trusts one public RPC endpoint.
- The desktop app has no MetaMask; buyers pay from any wallet and paste the transaction ID.

## Status

Early public versions. Download the app from https://peer-craft.com/download.

- 0.4.0: discount codes, pay at pickup, photos in reviews. New network: shops from 0.3.x must be set up again.
- 0.8.0: 3 options with 70 values each, a price and stock for each combination, 20 photos and 2 videos, paid personalization, files from the buyer. New network: shops and listings move by themselves (open 0.7.27 once before updating, so the site's side moves too); past orders, messages and reviews stay behind.
- 0.9.0: discount codes with a percent, an amount or free shipping, dates, a minimum and a use limit; sales per country and planned sales; "buy together" sets; gift wrap; free shipping from an amount; paid faster shipping; cancelled and refunded marks, several parcels per order; 5 files per digital listing. New network: shops, listings and settings move by themselves; past orders, messages and reviews stay behind, and sellers of digital listings add their files again once.
- 0.9.1 (same network): two people can run one shop (Settings > Helpers, `ui/src/lib/team.ts`): the helper's app asks in hidden messages and the owner's app, while it is open, checks the helper's rights and does it. About tab with a video, workshop photos and team; the part of the cover photo that shows in lists; the seller's own translations; message labels, archive and an automatic answer during vacation; digital files up to 20 MB; "Write it for me" asks short questions so nothing is left out.
- 0.9.2 (same network): "Complete my listings" (`ui/src/lib/gaps.ts`, `Gaps.svelte`) reads the seller's own texts with plain rules and adds the lengths, stone, metal, colour, type, countries and buyer question that a marketplace's file leaves out, after the seller has seen them. Import also reads the seller's own website (`web/src/link.js`: Shopify, WooCommerce, otherwise the sitemap). "Write it for me" is one box (words, pasted text or the link of a product on the seller's own site) and asks only for what is missing. Links to Etsy and other marketplaces are refused: Etsy's API terms (section 5) forbid automated reading of its pages without written permission.
