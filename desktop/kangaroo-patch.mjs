// Patches a fresh Kangaroo checkout for PeerCraft (run from the kangaroo folder).
// Adds the network mode (internet / host local network / join local network).
// Fails loudly if Kangaroo's code changed, so a build never silently loses the feature.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
function edit(file, anchor, replacement) {
  const s = fs.readFileSync(file, 'utf-8');
  if (!s.includes(anchor)) throw new Error(`kangaroo-patch: anchor not found in ${file}: ${anchor}`);
  fs.writeFileSync(file, s.replace(anchor, replacement));
}

fs.copyFileSync(path.join(here, 'pc-network.ts'), 'src/main/pc-network.ts');
fs.copyFileSync(path.join(here, 'pc-ai.ts'), 'src/main/pc-ai.ts');
fs.copyFileSync(path.join(here, 'pc-carry.ts'), 'src/main/pc-carry.ts');

// const.ts: export the binaries folder.
edit('src/main/const.ts', "const BINARIES_DIRECTORY = path.join(RESOURCES_DIRECTORY, 'bins');",
  "export const BINARIES_DIRECTORY = path.join(RESOURCES_DIRECTORY, 'bins');");

// launch.ts: use the local meeting point when chosen.
edit('src/main/launch.ts', "import { HolochainManager } from './holochainManager';",
  "import { HolochainManager } from './holochainManager';\nimport { pcNetworkUrls } from './pc-network';\nimport { BINARIES_DIRECTORY } from './const';");
edit('src/main/launch.ts', '  const holochainManager = await HolochainManager.launch(',
  '  const pcNet = pcNetworkUrls(BINARIES_DIRECTORY);\n  const holochainManager = await HolochainManager.launch(');
edit('src/main/launch.ts', 'runOptions.bootstrapUrl ? runOptions.bootstrapUrl.toString() : KANGAROO_CONFIG.bootstrapUrl,',
  'pcNet ? pcNet.bootstrapUrl : runOptions.bootstrapUrl ? runOptions.bootstrapUrl.toString() : KANGAROO_CONFIG.bootstrapUrl,');
edit('src/main/launch.ts', 'runOptions.relayUrl ? runOptions.relayUrl.toString() : KANGAROO_CONFIG.relayUrl,',
  'pcNet ? pcNet.relayUrl : runOptions.relayUrl ? runOptions.relayUrl.toString() : KANGAROO_CONFIG.relayUrl,');

// holochainManager.ts: a local meeting point speaks plain http.
edit('src/main/holochainManager.ts', "    conductorConfig.network.relay_url = relayUrl ? relayUrl : KANGAROO_CONFIG.relayUrl;",
  `    conductorConfig.network.relay_url = relayUrl ? relayUrl : KANGAROO_CONFIG.relayUrl;
    {
      const net: any = conductorConfig.network;
      const adv: any = net.advanced && typeof net.advanced === 'object' ? net.advanced : {};
      const iroh: any = adv.irohTransport && typeof adv.irohTransport === 'object' ? adv.irohTransport : {};
      if (String(net.relay_url).startsWith('http://')) iroh.relayAllowPlainText = true;
      else delete iroh.relayAllowPlainText;
      adv.irohTransport = iroh;
      net.advanced = adv;
    }`);

// index.ts: settings calls from the app window; saving restarts the app.
edit('src/main/index.ts', "  ipcMain.handle('get-name-and-version', () => ({",
  `  registerPcAi();
  registerPcCarry();
  ipcMain.handle('pc-net-get', () => pcNetInfo(BINARIES_DIRECTORY));
  ipcMain.handle('pc-net-set', (_e, n: PcNet) => {
    writePcNet(n);
    app.relaunch();
    app.exit(0);
  });
  ipcMain.handle('get-name-and-version', () => ({`);
const idx = fs.readFileSync('src/main/index.ts', 'utf-8');
fs.writeFileSync('src/main/index.ts',
  "import { pcNetInfo, writePcNet, PcNet } from './pc-network';\nimport { registerPcAi } from './pc-ai';\nimport { registerPcCarry } from './pc-carry';\nimport { BINARIES_DIRECTORY as PC_BINARIES_DIRECTORY } from './const';\n" +
  idx.replaceAll('pcNetInfo(BINARIES_DIRECTORY)', 'pcNetInfo(PC_BINARIES_DIRECTORY)'));

// preload: expose the two calls to the PeerCraft UI.
fs.appendFileSync('src/preload/happ.ts', `
contextBridge.exposeInMainWorld('__PEERCRAFT_NET__', {
  get: () => ipcRenderer.invoke('pc-net-get'),
  set: (n: { mode: string; host?: string }) => ipcRenderer.invoke('pc-net-set', n),
});
`);
// preload: shop carry-over between big versions (see pc-carry.ts and ui/src/lib/carry.ts).
fs.appendFileSync('src/preload/happ.ts', `
contextBridge.exposeInMainWorld('__PEERCRAFT_CARRY__', {
  get: () => ipcRenderer.invoke('pc-carry-get'),
  save: (text: string) => ipcRenderer.invoke('pc-carry-save', text),
});
`);
// preload: the AI assistants bridge (see pc-ai.ts and ui/src/lib/ai-bridge.ts).
fs.appendFileSync('src/preload/happ.ts', `
contextBridge.exposeInMainWorld('__PEERCRAFT_AI__', {
  info: () => ipcRenderer.invoke('pc-ai-info'),
  set: (on: boolean) => ipcRenderer.invoke('pc-ai-set', on),
  newToken: () => ipcRenderer.invoke('pc-ai-new-token'),
  listen: (cb: (req: { id: string; tool: string; args: unknown }) => void) => {
    ipcRenderer.removeAllListeners('pc-ai-req');
    ipcRenderer.on('pc-ai-req', (_e, req) => cb(req));
    ipcRenderer.send('pc-ai-ready');
  },
  respond: (id: string, ok: boolean, data: unknown) => ipcRenderer.send('pc-ai-res', { id, ok, data }),
});
`);
console.log('kangaroo-patch: applied');
