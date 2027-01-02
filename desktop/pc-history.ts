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
// service). It is never written unlocked with private details in it: where the system has no real
// key store (or its key can't be opened), the app leaves addresses, e-mails and personalization
// out of the copy (`private: false`), and a copy that still holds them is refused.
import { app, ipcMain, safeStorage } from 'electron';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const dir = () => app.getPath('appData');
// The big version a version (or a file's version label) belongs to, by the same rule as Kangaroo:
// 0.x.y changes network with x ("0.9"), 1.x.y and later only with the first number ("1").
// 1.0.0 named its file "1.0": that label still reads as big version "1" (see adoptOldName).
const bigOf = (v: string) => { const [a, b] = v.split('.'); return a === '0' ? `0.${b ?? '0'}` : a; };
const big = () => bigOf(app.getVersion());
const fileOf = (v: string) => path.join(dir(), `peercraft-history-${v}.bin`);
const LABEL = /^\d+(\.\d+)?$/;
const keyFile = () => path.join(dir(), 'peercraft-history.key');
const NAME = /^peercraft-history-(\d+(?:\.\d+)?)\.bin$/;
const MAX = 400_000_000;
// File start: "PCH1" then 1 = locked with the system key, 0 = not locked.
const MAGIC = Buffer.from('PCH1');

// null: no usable key store, or this computer's key can't be opened (then it is never replaced, so
// older copies stay readable once the key store works again).
function systemKey(): Buffer | null {
  if (!safeStorage.isEncryptionAvailable()) return null;
  // Linux without a keyring: Electron falls back to a fixed built-in password, which locks nothing.
  const backend = (safeStorage as any).getSelectedStorageBackend?.();
  if (process.platform === 'linux' && (!backend || backend === 'basic_text' || backend === 'unknown')) return null;
  try {
    if (fs.existsSync(keyFile())) return Buffer.from(safeStorage.decryptString(fs.readFileSync(keyFile())), 'base64');
    const key = crypto.randomBytes(32);
    fs.writeFileSync(keyFile(), safeStorage.encryptString(key.toString('base64')), { mode: 0o600, flag: 'wx' });
    return key;
  } catch (e) {
    console.error('History key: ', e);
    return null;
  }
}

/** A copy with buyers' private details in it: those may only be written locked. */
function hasPrivate(text: string) {
  try { return JSON.parse(text)?.private !== false; } catch { return true; }
}

function lock(text: string): Buffer | null {
  const key = systemKey(), data = Buffer.from(text, 'utf-8');
  if (!key) return hasPrivate(text) ? null : Buffer.concat([MAGIC, Buffer.from([0]), data]);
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

/** This big version's copy under a name from before the rule above ("1.0"): it becomes this
 *  version's file ("1"), so there is one copy per big version and it is not shown as an older one. */
function adoptOldName() {
  try {
    if (fs.existsSync(fileOf(big()))) return;
    const old = fs.readdirSync(dir()).map((n) => NAME.exec(n)?.[1]).filter((v): v is string => !!v && v !== big() && bigOf(v) === big()).sort().pop();
    if (old) fs.renameSync(fileOf(old), fileOf(big()));
  } catch (e) {
    console.error('History file name: ', e);
  }
}

export function registerPcHistory() {
  adoptOldName();
  // This version's copy: always this version's file, so a new version never overwrites an old one.
  ipcMain.handle('pc-history-save', (_e, text: unknown) => {
    if (typeof text !== 'string' || text.length > MAX) return false;
    // This computer's key exists but can't be opened: keep the copy there is, write nothing.
    if (fs.existsSync(keyFile()) && !systemKey()) return false;
    const body = lock(text);
    if (!body) return false;
    const tmp = fileOf(big()) + '.tmp';
    fs.writeFileSync(tmp, body, { mode: 0o600 });
    fs.renameSync(tmp, fileOf(big()));
    return true;
  });
  // Whether private details (addresses...) can go in the copy: only when it can be locked.
  ipcMain.handle('pc-history-lockable', () => !!systemKey());
  // The big versions with a copy, this one included (marked `now`).
  ipcMain.handle('pc-history-list', () => {
    try {
      return fs.readdirSync(dir()).flatMap((n) => {
        const v = NAME.exec(n)?.[1];
        return v ? [{ version: v, now: bigOf(v) === big(), size: fs.statSync(path.join(dir(), n)).size }] : [];
      });
    } catch {
      return [];
    }
  });
  // The person removes a copy from an EARLIER version (this version's own is kept up to date).
  ipcMain.handle('pc-history-delete', (_e, v: unknown) => {
    if (typeof v !== 'string' || !LABEL.test(v) || bigOf(v) === big()) return false;
    try { fs.rmSync(fileOf(v), { force: true }); return true; } catch { return false; }
  });
  ipcMain.handle('pc-history-get', (_e, v: unknown) => {
    if (typeof v !== 'string' || !LABEL.test(v)) return null;
    try { return open(fs.readFileSync(fileOf(v))); } catch { return null; }
  });
}
