# PeerCraft

Peer-to-peer marketplace hApp for digital goods on Holochain 0.7.2 (hdk 0.7.2, hdi 0.8.2). See README.md.

- Use the `holochain` skill in `.claude/skills/holochain` (Soushi888/holochain-agent-skills v1.0.0-rc.3) for Holochain work.
- Build: `npm run build:happ`. Tests: `cargo test` (Sweettest, two agents). Tests set `admin_interfaces = None` because some CI containers have no IPv6 loopback.
- Keystore (lair) requests are capped near 8 KiB: never pass file contents to `*_encrypt`/`*_decrypt` host functions. Files are encrypted in the zome with XChaCha20-Poly1305; only the 32-byte key is boxed for the buyer.
- The project owner is not a developer and writes in Turkish: explain results simply, in Turkish.
- Kangaroo never offers a new breaking version (0.8 → 0.9) by itself; from 0.8.1 desktop/pc-update.ts shows a download notice. Older apps must download by hand.
- Desktop app version lives in `.github/workflows/desktop.yaml` (`APP_VERSION`). Kangaroo installs the hApp only once per breaking version (0.2.x) and keeps data per breaking version: bump the minor version whenever zome code changes, and keep `NETWORK_SEED` in web/deploy at `PeerCraft-<breaking>`. A bump starts users on a fresh network (tell the owner).
- Before planning a breaking release, see if the feature fits the room left for it: the `more` text (JSON) on shops, listings and orders, and `Note` entries (`add_note`, `get_notes`, `delete_note`, `web_notes`) attached to anything. No price rule reads them, so prices still need a breaking release. New categories only need the app and website lists.
- Never print or log order addresses. Helpers (`ui/src/lib/team.ts`) get a rights check in the owner's app for every request: a new kind of request needs one too. Messages that start with `\u2063pcteam:` are between apps and must stay out of the inbox, notifications and automatic answers.
