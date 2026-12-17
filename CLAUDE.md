# PeerCraft

Peer-to-peer marketplace hApp for digital goods on Holochain 0.7.2 (hdk 0.7.2, hdi 0.8.2). See README.md.

- Use the `holochain` skill in `.claude/skills/holochain` (Soushi888/holochain-agent-skills v1.0.0-rc.3) for Holochain work.
- Build: `npm run build:happ`. Tests: `cargo test` (Sweettest, two agents). Tests set `admin_interfaces = None` because some CI containers have no IPv6 loopback.
- Keystore (lair) requests are capped near 8 KiB: never pass file contents to `*_encrypt`/`*_decrypt` host functions. Files are encrypted in the zome with XChaCha20-Poly1305; only the 32-byte key is boxed for the buyer.
- The project owner is not a developer and writes in Turkish: explain results simply, in Turkish.
