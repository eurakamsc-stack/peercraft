// The seller's own shop on another computer (copied into Kangaroo's src/main by kangaroo-patch.mjs).
//
// A shop belongs to a key. The key lives in the keystore files on the seller's computer, so a lost
// computer used to mean a NEW shop (ui/src/lib/vault.ts puts the listings in it). With these files
// in the seller's locked recovery copy, the SAME shop comes back: the files are put in place before
// anything starts, and Holochain reads the shop's own history back from the network
// (`restore_from_dht`): orders, addresses, messages, listings.
//
// The danger: two computers writing with one key split the shop's history, and the network then
// refuses that shop for good. So the seller is asked first, the site keeps a mark of which computer
// has the shop (web/src/vault.js, "take"), and the app on the other computer stops when it sees it.
//
//   pack      -> the keystore as a small bundle (only without an opening password: the seller might
//                not remember it on the new computer, and could not get in)
//   order     -> what the app window asks: files go to restore-in/, the app starts again
//   applyOrders -> at the next start, before the keystore opens: the old data moves aside
//                (before-restore-*, kept 30 days) and the files take their place
//   wait      -> after the install: until Holochain has the whole history. Not in time, or refused:
//                everything goes back to how it was and the app window says so.
import fs from 'fs';
import path from 'path';

export type KeyBundle = { v: 1; agent: string; dna: string; config: string; store: string; pw: string };
type Admin = any;

const KEEP_MS = 30 * 86400_000, WAIT_MS = 15 * 60_000;
/** Before the network is asked: time for the last things the other computer wrote to reach everyone.
 *  (Holochain then only takes a history that several computers agree on, and asks again until they do.) */
const SETTLE_MS = 3 * 60_000;
const IN = 'restore-in', STATE = 'restore-state.json', UNDO = 'restore-undo', RESULT = 'restore-result.json';
const CONFIG = 'lair-keystore-config.yaml';
const b64u = (b: Uint8Array) => 'u' + Buffer.from(b).toString('base64url');
const unb64u = (s: string) => new Uint8Array(Buffer.from(s.slice(1), 'base64url'));
const readJson = (f: string) => { try { return JSON.parse(fs.readFileSync(f, 'utf-8')); } catch { return null; } };

/** The keystore is one SQLite file plus its write-ahead log. This puts the log's finished pages
 *  into a copy of the file (what SQLite itself does when it closes): small, and one file to keep.
 *  The pages stay encrypted as they are. Null: the log can't be read, so no bundle this time. */
export function foldLog(db: Buffer, wal: Buffer): Buffer | null {
  if (wal.length < 32) return db;
  const magic = wal.readUInt32BE(0);
  if (magic !== 0x377f0682 && magic !== 0x377f0683) return null;
  const big = magic === 0x377f0683, size = wal.readUInt32BE(8);
  if (size < 512 || size > 65536) return null;
  let a = 0, b = 0;
  const sum = (buf: Buffer) => {
    for (let i = 0; i < buf.length; i += 8) {
      a = (a + (big ? buf.readUInt32BE(i) : buf.readUInt32LE(i)) + b) >>> 0;
      b = (b + (big ? buf.readUInt32BE(i + 4) : buf.readUInt32LE(i + 4)) + a) >>> 0;
    }
  };
  sum(wal.subarray(0, 24));
  if (a !== wal.readUInt32BE(24) || b !== wal.readUInt32BE(28)) return null;
  const salt = wal.subarray(16, 24), pages = new Map<number, Buffer>();
  let waiting: [number, Buffer][] = [], total = 0;
  for (let at = 32; at + 24 + size <= wal.length; at += 24 + size) {
    const head = wal.subarray(at, at + 24), page = wal.subarray(at + 24, at + 24 + size);
    if (!head.subarray(8, 16).equals(salt)) break;
    sum(head.subarray(0, 8)); sum(page);
    if (a !== head.readUInt32BE(16) || b !== head.readUInt32BE(20)) break;
    waiting.push([head.readUInt32BE(0), page]);
    const done = head.readUInt32BE(4); // pages in the file after this write, 0 in the middle of one
    if (done) { for (const [n, p] of waiting) pages.set(n, p); waiting = []; total = done; }
  }
  if (!total) return db;
  const out = Buffer.alloc(total * size);
  db.copy(out, 0, 0, Math.min(db.length, out.length));
  for (const [n, p] of pages) if (n <= total) p.copy(out, (n - 1) * size);
  return out;
}

/** Another computer has other folders, so its own keystore settings stay and only the secrets are
 *  taken over, each in its exact shape: nothing else from the copy (a setting could name a program). */
export function joinConfig(here: string, from: string): string | null {
  const TEXT = '[A-Za-z0-9_-]+';
  const shapes = [['databaseSalt', TEXT], ['runtimeSecretsSalt', TEXT], ['runtimeSecretsMemLimit', '\\d+'], ['runtimeSecretsOpsLimit', '\\d+']]
    .map(([k, v]) => new RegExp(`^${k}: ${v}$`, 'm'))
    .concat(['runtimeSecretsContextKey', 'runtimeSecretsIdSeed'].map((k) => new RegExp(`^${k}:\\n- ${TEXT}\\n- ${TEXT}$`, 'm')));
  let out = here.replace(/\r\n/g, '\n');
  const src = from.replace(/\r\n/g, '\n');
  for (const re of shapes) {
    const theirs = re.exec(src)?.[0];
    if (!theirs || !re.test(out)) return null;
    out = out.replace(re, () => theirs);
  }
  const key = /^connectionUrl: .*(\?k=[\w-]+)$/m.exec(src)?.[1];
  if (!key || !/^connectionUrl: .*\?k=[\w-]+$/m.test(out)) return null;
  return out.replace(/^(connectionUrl: .*)\?k=[\w-]+$/m, (_, url) => url + key);
}

const cellOf = (apps: any[], appId: string) => {
  const info = apps.find((a) => a.installed_app_id === appId)?.cell_info;
  const c: any = info && Object.values(info).flat().find((x: any) => x?.type === 'provisioned');
  return c?.value?.cell_id as [Uint8Array, Uint8Array] | undefined;
};

export async function pack(dataDir: string, admin: Admin, appId: string): Promise<KeyBundle | null> {
  const ks = path.join(dataDir, 'keystore'), pwFile = path.join(dataDir, '.pw');
  if (!fs.existsSync(pwFile) || fs.existsSync(path.join(dataDir, STATE))) return null;
  const cell = cellOf(await admin.listApps({}), appId);
  if (!cell) return null;
  const db = path.join(ks, 'store_file'), log = db + '-wal';
  const look = () => [db, log].map((f) => { try { const s = fs.statSync(f); return `${s.size}.${s.mtimeMs}`; } catch { return '-'; } }).join();
  for (let i = 0; i < 3; i++) {
    const before = look();
    const store = foldLog(fs.readFileSync(db), fs.existsSync(log) ? fs.readFileSync(log) : Buffer.alloc(0));
    if (look() !== before) { await new Promise((r) => setTimeout(r, 500)); continue; } // written meanwhile
    if (!store) return null;
    return { v: 1, agent: b64u(cell[1]), dna: b64u(cell[0]), config: fs.readFileSync(path.join(ks, CONFIG), 'utf-8'),
      store: store.toString('base64'), pw: fs.readFileSync(pwFile, 'utf-8') };
  }
  return null;
}

const good = (k: any): k is KeyBundle => k?.v === 1 && /^uhCAk[\w-]{48}$/.test(k.agent) && /^uhC0k[\w-]{48}$/.test(k.dna)
  && typeof k.config === 'string' && k.config.length < 20_000 && typeof k.store === 'string' && k.store.length < 20_000_000
  && typeof k.pw === 'string' && k.pw.length > 0 && k.pw.length < 200;

/** "ok": the files wait for the next start. "other": the copy is from another (earlier) network. */
export async function order(dataDir: string, admin: Admin, appId: string, k: unknown): Promise<'ok' | 'other' | 'bad'> {
  if (!good(k)) return 'bad';
  const cell = cellOf(await admin.listApps({}), appId);
  if (!cell || b64u(cell[0]) !== k.dna) return 'other';
  const config = joinConfig(fs.readFileSync(path.join(dataDir, 'keystore', CONFIG), 'utf-8'), k.config);
  if (!config) return 'bad';
  const dir = path.join(dataDir, IN);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(path.join(dir, 'keystore'), { recursive: true, mode: 0o700 });
  fs.writeFileSync(path.join(dir, 'keystore', CONFIG), config, { mode: 0o600 });
  fs.writeFileSync(path.join(dir, 'keystore', 'store_file'), Buffer.from(k.store, 'base64'), { mode: 0o600 });
  fs.writeFileSync(path.join(dir, '.pw'), k.pw, { mode: 0o600 });
  fs.rmSync(path.join(dataDir, RESULT), { force: true });
  // Last: only a whole order counts.
  fs.writeFileSync(path.join(dir, 'order.json'), JSON.stringify({ agent: k.agent, back: `before-restore-${Date.now()}` }));
  return 'ok';
}

const PARTS = ['conductor', 'keystore', '.pw'];
/** Right after a restart Windows can still hold files of the app that just closed: tried for 20 seconds. */
function patient(f: () => void) {
  for (let i = 0; ; i++) {
    try { return f(); } catch (e) {
      if (i >= 40) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 500);
    }
  }
}
/** Call at every start before the keystore opens. Stopping halfway does no harm: it goes on next time. */
export function applyOrders(dataDir: string) {
  try {
    for (const name of fs.readdirSync(dataDir)) {
      const at = Number(/^before-restore-(\d+)$/.exec(name)?.[1]);
      if (at && Date.now() - at > KEEP_MS) fs.rmSync(path.join(dataDir, name), { recursive: true, force: true });
    }
    const undo = path.join(dataDir, UNDO), state = path.join(dataDir, STATE);
    if (fs.existsSync(undo)) {
      const s = readJson(state), back = path.join(dataDir, String(s?.back ?? 'none'));
      if (fs.existsSync(back)) {
        if (!s.pw) fs.rmSync(path.join(dataDir, '.pw'), { force: true }); // it had an opening password
        for (const p of PARTS) {
          const was = path.join(back, p), now = path.join(dataDir, p);
          if (!fs.existsSync(was)) continue;
          patient(() => { fs.rmSync(now, { recursive: true, force: true }); fs.renameSync(was, now); });
        }
        fs.rmSync(back, { recursive: true, force: true });
      }
      fs.rmSync(state, { force: true });
      fs.rmSync(undo, { force: true });
    }
    const dir = path.join(dataDir, IN), o = readJson(path.join(dir, 'order.json'));
    if (!o) return;
    const back = path.join(dataDir, o.back);
    fs.mkdirSync(back, { recursive: true, mode: 0o700 });
    const moved: string[] = [];
    try {
      for (const p of PARTS) {
        const now = path.join(dataDir, p), was = path.join(back, p);
        if (fs.existsSync(now) && !fs.existsSync(was)) { patient(() => fs.renameSync(now, was)); moved.push(p); }
      }
    } catch (e) { // all or nothing: this start goes on with the old data, the next one tries again
      for (const p of moved) fs.renameSync(path.join(back, p), path.join(dataDir, p));
      throw e;
    }
    fs.rmSync(path.join(dataDir, 'keystore'), { recursive: true, force: true });
    fs.cpSync(path.join(dir, 'keystore'), path.join(dataDir, 'keystore'), { recursive: true });
    fs.mkdirSync(path.join(dataDir, 'conductor'), { recursive: true });
    fs.copyFileSync(path.join(dir, '.pw'), path.join(dataDir, '.pw'));
    fs.writeFileSync(state, JSON.stringify({ agent: o.agent, back: o.back, pw: fs.existsSync(path.join(back, '.pw')), at: Date.now() }));
    fs.rmSync(dir, { recursive: true, force: true });
  } catch (e) {
    console.error('[peercraft] shop keys: ', e);
  }
}

/** The key to install the app with while a shop is being brought back, else null. */
export function restoring(dataDir: string): Uint8Array | null {
  const s = readJson(path.join(dataDir, STATE));
  return s?.agent ? unb64u(s.agent) : null;
}
export async function settle(dataDir: string, ms = SETTLE_MS) {
  const left = (Number(readJson(path.join(dataDir, STATE))?.at) || 0) + ms - Date.now();
  if (left > 0) await new Promise((r) => setTimeout(r, Math.min(left, ms)));
}
const result = (dataDir: string, ok: boolean, why = '') => fs.writeFileSync(path.join(dataDir, RESULT), JSON.stringify({ ok, why, at: Date.now() }));
/** Waits until the history is back. False: it could not be done; the next start has the old data again. */
export async function wait(dataDir: string, admin: Admin, appId: string, max = WAIT_MS): Promise<boolean> {
  const end = (Number(readJson(path.join(dataDir, STATE))?.at) || Date.now()) + max;
  let status = '';
  for (;;) {
    const app = (await admin.listApps({})).find((a: any) => a.installed_app_id === appId);
    status = JSON.stringify(app?.status ?? 'none');
    if (app && !/restor/i.test(status)) break;
    if (!app || Date.now() > end) return fail(dataDir, app ? 'time' : status);
    await new Promise((r) => setTimeout(r, 2000));
  }
  return true;
}
export function fail(dataDir: string, why: string): false {
  console.error('[peercraft] shop not brought back: ', why);
  fs.writeFileSync(path.join(dataDir, UNDO), '1');
  result(dataDir, false, String(why).slice(0, 300));
  return false;
}
export function finished(dataDir: string) {
  fs.rmSync(path.join(dataDir, STATE), { force: true });
  result(dataDir, true);
}
/** What came of the last order; asked by the app window, which then takes it from here. */
export function lastResult(dataDir: string, forget = false): { ok: boolean } | null {
  const f = path.join(dataDir, RESULT), r = readJson(f);
  if (forget) fs.rmSync(f, { force: true });
  return r ? { ok: !!r.ok } : null;
}
