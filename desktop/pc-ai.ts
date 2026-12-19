// "AI assistants" bridge (copied into Kangaroo's src/main by kangaroo-patch.mjs).
// Lets the seller's own AI app (Claude desktop through the PeerCraft extension in
// mcp/) add and edit listings in THIS app. Off by default; the seller turns it on in
// Settings and pastes the key into the extension.
//
// The AI extension talks to a tiny web server on 127.0.0.1 (never reachable from other
// computers). Every request needs the secret key. The request is passed to the app
// window, which runs it with the seller's own keys, exactly as if they clicked.
import { app, ipcMain, WebContents } from 'electron';
import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import path from 'path';

export const PC_AI_PORT = 47321;
type AiSettings = { enabled: boolean; token: string };

const file = () => path.join(app.getPath('appData'), 'peercraft-ai.json');
const newToken = () => 'pc_' + crypto.randomBytes(24).toString('base64url');

function read(): AiSettings {
  try {
    const v = JSON.parse(fs.readFileSync(file(), 'utf-8'));
    if (typeof v?.token === 'string' && v.token.length >= 20) return { enabled: !!v.enabled, token: v.token };
  } catch {}
  return { enabled: false, token: newToken() };
}
function write(s: AiSettings) {
  fs.writeFileSync(file(), JSON.stringify(s), { mode: 0o600 });
}

let settings: AiSettings | null = null;
let server: http.Server | null = null;
let target: WebContents | null = null;
const pending = new Map<string, { done: (r: { ok: boolean; data: unknown }) => void }>();

function sameSecret(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function reply(res: http.ServerResponse, code: number, body: unknown) {
  res.writeHead(code, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
}

function handle(req: http.IncomingMessage, res: http.ServerResponse) {
  // Only local clients by name (stops web pages using DNS tricks), only the key holder.
  const host = String(req.headers.host || '').replace(/:\d+$/, '');
  if (host !== '127.0.0.1' && host !== 'localhost') return reply(res, 403, { error: 'forbidden' });
  if (req.headers.origin) return reply(res, 403, { error: 'forbidden' });
  const auth = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!settings?.enabled || !auth || !sameSecret(auth, settings.token)) return reply(res, 401, { error: 'PeerCraft key is wrong or AI access is turned off in PeerCraft > Settings.' });
  if (req.method !== 'POST' || req.url !== '/call') return reply(res, 404, { error: 'not found' });
  let size = 0;
  const parts: Buffer[] = [];
  req.on('data', (c: Buffer) => {
    size += c.length;
    if (size > 40_000_000) { reply(res, 413, { error: 'Too large: send fewer or smaller photos.' }); req.destroy(); return; }
    parts.push(c);
  });
  req.on('end', () => {
    if (res.writableEnded) return;
    let body: any;
    try { body = JSON.parse(Buffer.concat(parts).toString('utf-8')); } catch { return reply(res, 400, { error: 'bad json' }); }
    if (!target || target.isDestroyed()) return reply(res, 503, { error: 'Open the PeerCraft app window first.' });
    const id = crypto.randomUUID();
    const timer = setTimeout(() => { pending.delete(id); reply(res, 504, { error: 'PeerCraft took too long to answer.' }); }, 180_000);
    pending.set(id, { done: r => { clearTimeout(timer); pending.delete(id); r.ok ? reply(res, 200, { result: r.data }) : reply(res, 400, { error: String(r.data) }); } });
    target.send('pc-ai-req', { id, tool: String(body?.tool || ''), args: body?.args ?? {} });
  });
}

function startOrStop() {
  if (settings?.enabled && !server) {
    server = http.createServer(handle);
    server.on('error', e => { console.error('[peercraft-ai]', e); server = null; });
    server.listen(PC_AI_PORT, '127.0.0.1');
  } else if (!settings?.enabled && server) {
    server.close();
    server = null;
  }
}

export function registerPcAi() {
  settings = read();
  write(settings);
  ipcMain.handle('pc-ai-info', () => ({ enabled: settings!.enabled, token: settings!.token, port: PC_AI_PORT, running: !!server }));
  ipcMain.handle('pc-ai-set', (_e, on: boolean) => { settings = { ...settings!, enabled: !!on }; write(settings); startOrStop(); return !!server || !on; });
  ipcMain.handle('pc-ai-new-token', () => { settings = { ...settings!, token: newToken() }; write(settings); return settings.token; });
  ipcMain.on('pc-ai-ready', e => { target = e.sender; });
  ipcMain.on('pc-ai-res', (e, r: { id: string; ok: boolean; data: unknown }) => { if (e.sender === target) pending.get(r?.id)?.done(r); });
  startOrStop();
}
