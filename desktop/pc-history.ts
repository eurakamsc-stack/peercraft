// PeerCraft history between big versions (copied into Kangaroo's src/main by kangaroo-patch.mjs).
// A big version starts a new network, and orders, messages and reviews can't be written there
// again: the buyer signed them, and their private parts are locked with this version's keys.
// So each big version keeps a readable copy of this computer's own orders, messages and reviews
// (with the original signed records) in a file of its own, outside the versioned data folders:
// peercraft-history-<big version>.bin. Later versions show the older files and can bring the
// reviews back (see ui/src/lib/history.ts). The files never leave this computer.
//
// The copy holds buyers' addresses, so it is locked (AES-256-GCM) with a key that the operating
// system keeps for this user (Electron safeStorage: Windows DPAPI, macOS Keychain, Linux secret
// service). Where the system has no such store, the file is still readable only by this user.
import { app, ipcMain, safeStorage } from 'electron';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const dir = () => app.getPath('appData');
const big = () => app.getVersion().split('.').slice(0, 2).join('.');
const fileOf = (v: string) => path.join(dir(), `peercraft-history-${v}.bin`);
const keyFile = () => path.join(dir(), 'peercraft-history.key');
const NAME = /^peercraft-history-(\d+\.\d+)\.bin$/;
const MAX = 400_000_000;
// File start: "PCH1" then 1 = locked with the system key, 0 = not locked.
const MAGIC = Buffer.from('PCH1');

function systemKey(): Buffer | null {
  if (!safeStorage.isEncryptionAvailable()) return null;
  try {
    if (fs.existsSync(keyFile())) return Buffer.from(safeStorage.decryptString(fs.readFileSync(keyFile())), 'base64');
    const key = crypto.randomBytes(32);
    fs.writeFileSync(keyFile(), safeStorage.encryptString(key.toString('base64')), { mode: 0o600 });
    return key;
  } catch (e) {
    console.error('History key: ', e);
    return null;
  }
}

function lock(text: string): Buffer {
  const key = systemKey(), data = Buffer.from(text, 'utf-8');
  if (!key) return Buffer.concat([MAGIC, Buffer.from([0]), data]);
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([c.update(data), c.final()]);
  return Buffer.concat([MAGIC, Buffer.from([1]), iv, c.getAuthTag(), body]);
}

function open(buf: Buffer): string | null {
  if (buf.length < 5 || !buf.subarray(0, 4).equals(MAGIC)) return null;
  if (buf[4] === 0) return buf.subarray(5).toString('utf-8');
  const key = systemKey();
  if (!key || buf.length < 33) return null;
  try {
    const d = crypto.createDecipheriv('aes-256-gcm', key, buf.subarray(5, 17));
    d.setAuthTag(buf.subarray(17, 33));
    return Buffer.concat([d.update(buf.subarray(33)), d.final()]).toString('utf-8');
  } catch {
    return null;
  }
}

export function registerPcHistory() {
  // This version's copy: always this version's file, so a new version never overwrites an old one.
  ipcMain.handle('pc-history-save', (_e, text: unknown) => {
    if (typeof text !== 'string' || text.length > MAX) return false;
    const tmp = fileOf(big()) + '.tmp';
    fs.writeFileSync(tmp, lock(text), { mode: 0o600 });
    fs.renameSync(tmp, fileOf(big()));
    return true;
  });
  // The big versions with a copy, this one included (marked `now`).
  ipcMain.handle('pc-history-list', () => {
    try {
      return fs.readdirSync(dir()).flatMap((n) => {
        const v = NAME.exec(n)?.[1];
        return v ? [{ version: v, now: v === big(), size: fs.statSync(path.join(dir(), n)).size }] : [];
      });
    } catch {
      return [];
    }
  });
  ipcMain.handle('pc-history-get', (_e, v: unknown) => {
    if (typeof v !== 'string' || !/^\d+\.\d+$/.test(v)) return null;
    try { return open(fs.readFileSync(fileOf(v))); } catch { return null; }
  });
}
