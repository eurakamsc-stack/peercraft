# Staging: trying new versions before everyone gets them

PeerCraft has a TEST side next to the real one. New versions go there first; when the owner
says they are good, the same code goes to `main` and out to everyone. Nothing on the test side
is real, and nothing there can reach a real shop, order or payment.

| | Real | Test |
|---|---|---|
| Branch | `main` | `staging` |
| Desktop app | PeerCraft (`com.peercraft.app`), `desktop.yaml` | PeerCraft Test (`com.peercraft.test`), `desktop-test.yaml` |
| Downloads | GitHub release `v<version>` (latest) | GitHub pre-release `staging` (never latest) |
| Network | `PeerCraft-1.x.x` | `PeerCraft Test-1.0.0-t<hApp fingerprint>` |
| Website | peer-craft.com (Worker `peercraft`) | test.peer-craft.com (Worker `peercraft-test`, `wrangler deploy --env test`) |
| Server node | `node` at node.peer-craft.com, image `latest` | `node-test` at test-node.peer-craft.com (same server), image `staging` |
| Storage | KV `peercraft-members`, D1 `peercraft-visits` | KV `peercraft-test-members`, D1 `peercraft-test-visits` |

## How a test version is made

1. Push the change to `staging` (merge `main` into it first).
2. The test site (Workers Builds on `staging`) deploys by itself within a few minutes and brings the
   browser panel's screens (`/sell/`) with it: most changes show here, no server image needed.
3. `node-image-test.yaml` builds the test node's own image (tag `staging`). The server takes it
   within 5 minutes (`updater-test`) once `docker-compose.yml` on `main` names that tag. Needed only
   for changes in the seller service itself (`web/deploy/sellers/`).
4. `desktop-test.yaml` builds PeerCraft Test for Windows and Linux and replaces the `staging`
   pre-release: installers, `peercraft.happ`, `network_seed.txt`.
5. Try it on test.peer-craft.com, or install PeerCraft Test from the `staging` pre-release.
6. When it is good: merge the same change into `main` (with `[release]` for an app release).

The test network and its shops stay while the data rules (integrity zome) are unchanged: the
build then uses the published test hApp again. Changed data rules, a higher number in
`desktop/test-network.txt`, or running `desktop-test` by hand with "fresh_network", start a new, empty test network. Shops
made in the browser come over by themselves when their seller opens the panel (once the test node runs
the seller service with `followNetwork`, which comes with its image), and the test app puts its shop back from its own copy.

Website orders on the test site: the network settings name the REAL website node as the only one
that may place them, so `desktop-test.yaml` names no node when it builds a fresh test network (since
Jan 2 2027; before that every order placed on test.peer-craft.com was refused).

## What keeps the two apart

* `desktop/test-patch.mjs`: own app id and name (own program and data folder, own network),
  own appData files (`peercraft-test-*.json`), automatic updates and the "big new version"
  notice off, AI assistant on port 47322. No uninstall hook (removing the test app hides nothing).
* The test app's UI talks to `https://test.peer-craft.com` (replaced in the workflow).
* The test site has no secrets (no Stripe, Resend, Anthropic or owner key) and no Workers AI
  binding: card payments, e-mails, AI fill and the paid AI safety check are off there.
  `web/src/testsite.js` keeps search engines out and shows an orange TEST bar on every page.
* The test node is capped at 1 GB of memory and 1 CPU (`docker-compose.yml`): if it runs out,
  only it restarts. It shares the real node's meeting point; the network name keeps them apart.
* Browser sellers (`/sell/*`): served by the seller service on the test node
  (`SELLER_HOST=1`, `web/deploy/sellers/`), login codes shown on screen (`SELLER_SHOW_CODE=1`).

## One-time setup (owner's accounts)

1. Cloudflare DNS: `test-node` A record to the server's IP (5.222.123.150), **DNS only** (done Dec 30, 2026).
   `TEST_NODE_DOMAIN` in `web/deploy/server/docker-compose.yml` is `test-node.peer-craft.com`.
2. Cloudflare Workers & Pages: create a Worker from the GitHub repo, production branch
   `staging`, root `web`, deploy command `npx wrangler deploy --env test`. It makes the
   `peercraft-test` Worker and the custom domain test.peer-craft.com.
3. GitHub: create the `staging` branch from `main`.

Cost: none. Same server, same Cloudflare plan, GitHub Actions are free for a public repository.
