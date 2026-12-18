// PeerCraft network mode (copied into Kangaroo's src/main by kangaroo-patch.mjs).
// "internet": the normal meeting point on the internet.
// "host": this computer runs a meeting point for its local network (Wi-Fi/LAN),
//         so PeerCraft apps on the same network find each other without internet.
// "join": use the meeting point of another computer on the local network.
import { app } from 'electron';
import * as childProcess from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

export const PC_BOOT_PORT = 7788;
export type PcNet = { mode: 'internet' | 'host' | 'join'; host?: string };

const settingsFile = () => path.join(app.getPath('appData'), 'peercraft-network.json');

export function readPcNet(): PcNet {
  try {
    const v = JSON.parse(fs.readFileSync(settingsFile(), 'utf-8'));
    if (v && (v.mode === 'host' || (v.mode === 'join' && validHost(v.host)))) return v;
  } catch {}
  return { mode: 'internet' };
}

export function writePcNet(n: PcNet) {
  const clean: PcNet = n.mode === 'join' && validHost(n.host) ? { mode: 'join', host: n.host!.trim() }
    : n.mode === 'host' ? { mode: 'host' } : { mode: 'internet' };
  fs.writeFileSync(settingsFile(), JSON.stringify(clean));
}

function validHost(h: unknown): boolean {
  return typeof h === 'string' && /^[A-Za-z0-9.\-]{1,253}$/.test(h.trim());
}

export function lanAddresses(): string[] {
  const out: string[] = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal) out.push(a.address);
  }
  return out;
}

export function bootstrapBinary(binDir: string): string {
  return path.join(binDir, `kitsune2-bootstrap-srv${process.platform === 'win32' ? '.exe' : ''}`);
}

let bootHandle: childProcess.ChildProcess | undefined;
app.on('will-quit', () => { try { bootHandle?.kill(); } catch {} });

/** URLs to use instead of the built-in ones, or undefined for internet mode. */
export function pcNetworkUrls(binDir: string): { bootstrapUrl: string; relayUrl: string } | undefined {
  const n = readPcNet();
  if (n.mode === 'join') {
    const url = `http://${n.host}:${PC_BOOT_PORT}/`;
    return { bootstrapUrl: url, relayUrl: url };
  }
  if (n.mode === 'host') {
    const bin = bootstrapBinary(binDir);
    if (!fs.existsSync(bin)) {
      console.error('[peercraft] local meeting point not bundled; using the internet');
      return undefined;
    }
    if (!bootHandle) {
      bootHandle = childProcess.spawn(bin, ['--listen', `0.0.0.0:${PC_BOOT_PORT}`], {
        env: { ...process.env, RUST_LOG: 'warn' },
        stdio: 'ignore',
        windowsHide: true,
      });
      bootHandle.on('exit', code => console.error(`[peercraft] local meeting point exited (${code})`));
    }
    const url = `http://127.0.0.1:${PC_BOOT_PORT}/`;
    return { bootstrapUrl: url, relayUrl: url };
  }
  return undefined;
}

export function pcNetInfo(binDir: string) {
  return { ...readPcNet(), addresses: lanAddresses(), port: PC_BOOT_PORT, canHost: fs.existsSync(bootstrapBinary(binDir)) };
}
