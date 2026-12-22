// PeerCraft shop carry-over (copied into Kangaroo's src/main by kangaroo-patch.mjs).
// The app keeps an up-to-date copy of the seller's shop (shop + listings) in one file
// outside the versioned data folders. A new big version (fresh network) finds it on
// first start and puts the shop back, so sellers never re-enter anything.
import { app, ipcMain } from 'electron';
import fs from 'fs';
import path from 'path';

const file = () => path.join(app.getPath('appData'), 'peercraft-shop-carry.json');
// The copy a big version found when it first started (0.8 finds the one from 0.7), kept as it
// was in case something goes wrong while the shop is put back.
const before = () => path.join(app.getPath('appData'), `peercraft-shop-carry.before-${app.getVersion().split('.').slice(0, 2).join('.')}.json`);
// Longest text Electron passes in one go is about 500 million characters.
const MAX = 400_000_000;

export function registerPcCarry() {
  ipcMain.handle('pc-carry-get', () => {
    try { return fs.readFileSync(file(), 'utf-8'); } catch { return null; }
  });
  ipcMain.handle('pc-carry-save', (_e, text: unknown) => {
    if (typeof text !== 'string' || text.length > MAX) return false;
    if (fs.existsSync(file()) && !fs.existsSync(before())) fs.copyFileSync(file(), before());
    const tmp = file() + '.tmp';
    fs.writeFileSync(tmp, text, { mode: 0o600 });
    fs.renameSync(tmp, file());
    return true;
  });
}
