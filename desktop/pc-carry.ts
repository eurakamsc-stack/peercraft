// PeerCraft shop carry-over (copied into Kangaroo's src/main by kangaroo-patch.mjs).
// The app keeps an up-to-date copy of the seller's shop (shop + listings) in one file
// outside the versioned data folders. A new big version (fresh network) finds it on
// first start and puts the shop back, so sellers never re-enter anything.
import { app, ipcMain } from 'electron';
import fs from 'fs';
import path from 'path';

const file = () => path.join(app.getPath('appData'), 'peercraft-shop-carry.json');

export function registerPcCarry() {
  ipcMain.handle('pc-carry-get', () => {
    try { return fs.readFileSync(file(), 'utf-8'); } catch { return null; }
  });
  ipcMain.handle('pc-carry-save', (_e, text: unknown) => {
    if (typeof text !== 'string' || text.length > 80_000_000) return false;
    const tmp = file() + '.tmp';
    fs.writeFileSync(tmp, text);
    fs.renameSync(tmp, file());
    return true;
  });
}
