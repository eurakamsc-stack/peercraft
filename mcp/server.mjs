#!/usr/bin/env node
// PeerCraft extension for AI apps (MCP over stdio, no dependencies).
// Passes listing tools to the PeerCraft desktop app running on this computer
// (Settings > AI assistant must be on; PEERCRAFT_TOKEN is the key shown there).
import { readFile } from 'node:fs/promises';
import { extname, isAbsolute } from 'node:path';
import { homedir } from 'node:os';

const PORT = Number(process.env.PEERCRAFT_PORT || 47321);
const TOKEN = (process.env.PEERCRAFT_TOKEN || '').trim();
const VERSION = '0.1.0';
const MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.heic': 'image/heic' };

const photosProp = {
  type: 'array', maxItems: 5,
  items: { type: 'string' },
  description: 'Photos, first one is the cover: full paths of image files on this computer (e.g. C:\\Users\\me\\Pictures\\ring.jpg or ~/Pictures/ring.jpg), https links, or data:image URLs.',
};
const TOOLS = [
  { name: 'shop_info', description: "The seller's PeerCraft shop: name, currency, sections, allowed categories and listing count. Call this first.",
    inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true } },
  { name: 'list_listings', description: 'List the listings in the shop (id, title, price, quantity, tags, photo count). Optional search by title or tag.',
    inputSchema: { type: 'object', properties: { search: { type: 'string' } } }, annotations: { readOnlyHint: true } },
  { name: 'get_listing', description: 'Full details of one listing by id.',
    inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] }, annotations: { readOnlyHint: true } },
  { name: 'create_listing',
    description: 'Create a listing; it is visible to buyers at once. Only state facts the seller gave you: never guess the material, stone, metal or size from a photo; ask the seller instead. Price is in the shop currency (see shop_info).',
    inputSchema: { type: 'object', required: ['title', 'price'], properties: {
      title: { type: 'string', maxLength: 140 }, description: { type: 'string' },
      price: { type: 'string', description: 'e.g. "24.50"' },
      kind: { type: 'string', enum: ['physical', 'digital'], description: 'physical (default) or digital. Digital files must be added in the app.' },
      category: { type: 'string', description: 'One of the categories from shop_info.' },
      tags: { type: 'array', items: { type: 'string' }, maxItems: 13, description: 'Up to 13 search words.' },
      quantity: { type: 'integer', minimum: 0, description: 'Items in stock (physical). Default 1.' },
      shipping_price: { type: 'string', description: 'Shipping fee in shop currency (physical). Default 0.' },
      processing_days: { type: 'integer', minimum: 0, maximum: 90, description: 'Days to prepare before shipping. Default 3.' },
      ships_to: { type: 'array', items: { type: 'string' }, description: 'Countries; empty = worldwide.' },
      section: { type: 'string', description: 'One of the shop sections, optional.' },
      photos: photosProp } } },
  { name: 'update_listing', description: 'Change a listing. Only the fields you send change. Sending photos replaces all photos.',
    inputSchema: { type: 'object', required: ['id'], properties: {
      id: { type: 'string' }, title: { type: 'string' }, description: { type: 'string' }, price: { type: 'string' },
      category: { type: 'string' }, tags: { type: 'array', items: { type: 'string' }, maxItems: 13 }, quantity: { type: 'integer', minimum: 0 },
      shipping_price: { type: 'string' }, processing_days: { type: 'integer', minimum: 0, maximum: 90 }, section: { type: 'string' }, photos: photosProp } } },
];

async function toDataUrl(src) {
  const s = String(src || '').trim();
  if (s.startsWith('data:image/')) return s;
  if (/^https?:\/\//i.test(s)) {
    const r = await fetch(s, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(`Could not download photo ${s} (${r.status})`);
    const type = (r.headers.get('content-type') || '').split(';')[0];
    if (!type.startsWith('image/')) throw new Error(`Not an image: ${s}`);
    return `data:${type};base64,${Buffer.from(await r.arrayBuffer()).toString('base64')}`;
  }
  let p = s.replace(/^file:\/\//, '');
  if (p.startsWith('~')) p = homedir() + p.slice(1);
  if (!isAbsolute(p)) throw new Error(`Give the full path of the photo: ${s}`);
  const type = MIME[extname(p).toLowerCase()];
  if (!type) throw new Error(`Not a supported photo type: ${s} (use jpg, png or webp)`);
  return `data:${type};base64,${(await readFile(p)).toString('base64')}`;
}

async function callApp(tool, args) {
  if (!TOKEN) throw new Error('No PeerCraft key: open PeerCraft > Settings > AI assistant, copy the key and paste it in the PeerCraft extension settings.');
  if (Array.isArray(args.photos)) args = { ...args, photos: await Promise.all(args.photos.slice(0, 5).map(toDataUrl)) };
  let r;
  try {
    r = await fetch(`http://127.0.0.1:${PORT}/call`, {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${TOKEN}` },
      body: JSON.stringify({ tool, args }), signal: AbortSignal.timeout(200000),
    });
  } catch {
    throw new Error('PeerCraft is not reachable. Open the PeerCraft app and turn on Settings > AI assistant.');
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `PeerCraft answered ${r.status}`);
  return j.result;
}

function send(msg) { process.stdout.write(JSON.stringify(msg) + '\n'); }

async function onMessage(m) {
  const { id, method, params } = m;
  if (id === undefined) return; // notifications
  try {
    let result;
    if (method === 'initialize') {
      result = { protocolVersion: params?.protocolVersion || '2025-06-18', capabilities: { tools: {} },
        serverInfo: { name: 'peercraft', version: VERSION },
        instructions: 'Tools to add and edit listings in the seller\'s PeerCraft shop (the PeerCraft app must be open). Start with shop_info. Ask the seller for facts you cannot see (material, stone, size, price); never guess them. New listings are public immediately.' };
    } else if (method === 'ping') result = {};
    else if (method === 'tools/list') result = { tools: TOOLS };
    else if (method === 'tools/call') {
      const name = params?.name;
      if (!TOOLS.some(t => t.name === name)) throw Object.assign(new Error(`Unknown tool ${name}`), { code: -32602 });
      try {
        const out = await callApp(name, params?.arguments || {});
        result = { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] };
      } catch (e) {
        result = { content: [{ type: 'text', text: String(e?.message || e) }], isError: true };
      }
    } else throw Object.assign(new Error(`Method not found: ${method}`), { code: -32601 });
    send({ jsonrpc: '2.0', id, result });
  } catch (e) {
    send({ jsonrpc: '2.0', id, error: { code: e.code || -32603, message: String(e.message || e) } });
  }
}

let buf = '';
let inflight = 0, ended = false;
process.stdin.setEncoding('utf8');
process.stdin.on('data', chunk => {
  buf += chunk;
  let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i).trim();
    buf = buf.slice(i + 1);
    if (!line) continue;
    let m;
    try { m = JSON.parse(line); } catch { send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); continue; }
    inflight++;
    onMessage(m).finally(() => { inflight--; if (ended && !inflight) process.exit(0); });
  }
});
process.stdin.on('end', () => { ended = true; if (!inflight) process.exit(0); });
