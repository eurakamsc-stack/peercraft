// PeerCraft "farewell" file (copied into Kangaroo's src/main by kangaroo-patch.mjs).
// When the seller removes PeerCraft, the Windows uninstaller and the Linux .deb remove step send
// this file to peer-craft.com, and the shop is hidden there at once (web/src/away.js). It holds
// only { store, token }: the token can hide the shop and nothing else (no moving, no changes).
// It lives next to the carry-over file, outside the versioned data folders, where the
// uninstallers look for it (desktop/farewell-patch.mjs). macOS has no uninstall step: there the
// app's own "Close my shop" button does the same (ui/src/views/CloseShop.svelte).
import { app, ipcMain } from 'electron';
import fs from 'fs';
import path from 'path';

const file = () => path.join(app.getPath('appData'), 'peercraft-farewell.json');
const ID = /^[A-Za-z0-9_-]{20,120}$/;
const TOKEN = /^[0-9a-f]{64}$/;

export function registerPcFarewell() {
  ipcMain.handle('pc-farewell-save', (_e, v: unknown) => {
    const x = v as { store?: unknown; token?: unknown } | null;
    if (!x || typeof x.store !== 'string' || !ID.test(x.store) || typeof x.token !== 'string' || !TOKEN.test(x.token)) return false;
    const text = JSON.stringify({ store: x.store, token: x.token });
    try { if (fs.readFileSync(file(), 'utf-8') === text) return true; } catch {}
    const tmp = file() + '.tmp';
    fs.writeFileSync(tmp, text, { mode: 0o600 });
    fs.renameSync(tmp, file());
    return true;
  });
}
