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
fs.copyFileSync(path.join(here, 'pc-history.ts'), 'src/main/pc-history.ts');
fs.copyFileSync(path.join(here, 'pc-update.ts'), 'src/main/pc-update.ts');
fs.copyFileSync(path.join(here, 'pc-farewell.ts'), 'src/main/pc-farewell.ts');
fs.copyFileSync(path.join(here, 'pc-keys.ts'), 'src/main/pc-keys.ts');

// Holochain engine: Kangaroo pins 0.7.0; ship the current 0.7 release instead. The keystore
// (lair 0.9) needs the matching zome call signer. Hashes: sha256 of the files on
// github.com/holochain/holochain/releases/tag/holochain-<HOLOCHAIN>.
const HOLOCHAIN = '0.7.3';
const HASHES = {
  holochain: {
    'x86_64-unknown-linux-gnu': '1221b0c240ae305f64fa34cc75abbbeb07d2a91e54b031ceb29ec0c3ee63f30a',
    'aarch64-unknown-linux-gnu': 'd299981fa009cc1c972544a95d707c9ebcb20dc36acb3382883e8fea8a2f949f',
    'x86_64-pc-windows-msvc.exe': 'b47cb75c92a51e0d0187e5ce69991a60451ab7937ceaa78df27f28d8466a2f0f',
    'x86_64-apple-darwin': '9873668f5f505bae62270396eea7de9815be97806a2566f4d06a37a0fdaa2a4e',
    'aarch64-apple-darwin': '504348513c51dd2dfff0aaee16195ba68495215bd1ee795fd18f14a746b26158',
  },
  lair: {
    'x86_64-unknown-linux-gnu': '95ca0b37da11429488d210caead305cebbf076fdd5a8ef0479b79c99722bdca7',
    'aarch64-unknown-linux-gnu': '2dc8352547fe9f1721751f6f66aae583c7fc454cee28fd7b8b3f2194fa2d3a15',
    'x86_64-pc-windows-msvc.exe': '1d46631b30cd549d5648d9ac1781c8a1e48f2c93abed83134dfd743ff5551a61',
    'x86_64-apple-darwin': '90174d454c6d1ac33a0994983d9a5006b473c1d76400c6071eac5abc03842911',
    'aarch64-apple-darwin': '47cdf4ced9388ec877dfdf2df2eaf9dedd9e3fde7d4f703832f01f8bb256304c',
  },
};
{
  let c = fs.readFileSync('kangaroo.config.ts', 'utf-8');
  const swap = (re, to) => { if (!re.test(c)) throw new Error(`kangaroo-patch: not found in kangaroo.config.ts: ${re}`); c = c.replace(re, to); };
  swap(/holochainVersion: '0\.7\.\d+'/, `holochainVersion: '${HOLOCHAIN}'`);
  for (const bin of ['holochain', 'lair'])
    swap(new RegExp(`\\b${bin}: \\{\\s*sha256: \\{[^}]*\\}`), `${bin}: { sha256: ${JSON.stringify(HASHES[bin])}`);
  fs.writeFileSync('kangaroo.config.ts', c);
  const pkg = JSON.parse(fs.readFileSync('package.json', 'utf-8'));
  const deps = [pkg.dependencies, pkg.devDependencies].find((d) => d?.['@holochain/hc-spin-rust-utils']);
  if (!deps) throw new Error('kangaroo-patch: hc-spin-rust-utils not found in package.json');
  deps['@holochain/hc-spin-rust-utils'] = '0.700.2';
  deps['@holochain/client'] = '0.21.2';
  fs.writeFileSync('package.json', JSON.stringify(pkg, null, 2) + '\n');
}
fs.copyFileSync(path.join(here, 'pc-engine.ts'), 'src/main/pc-engine.ts');
edit('src/main/launch.ts', "import { ZomeCallSigner } from '@holochain/hc-spin-rust-utils';",
  "import { ZomeCallSigner } from '@holochain/hc-spin-rust-utils';\nimport { keepDataBeforeNewEngine } from './pc-engine';");
edit('src/main/launch.ts', '  if (!kangarooFs.keystoreInitialized()) {',
  '  keepDataBeforeNewEngine(kangarooFs.profileDataDir);\n  if (!kangarooFs.keystoreInitialized()) {');

// The opening window in PeerCraft's look and in the computer's language (see splash/).
for (const f of ['index.css', 'inter-tight-latin-wght-normal.woff2', 'inter-tight-latin-ext-wght-normal.woff2'])
  fs.copyFileSync(path.join(here, 'splash', f), path.join('src/renderer', f));
// Same picture as Kangaroo's, with white letters for the black background.
if (!fs.existsSync('src/renderer/img/powered_by_holochain.png')) throw new Error('kangaroo-patch: powered_by_holochain.png moved');
fs.copyFileSync(path.join(here, 'splash', 'powered_by_holochain.png'), 'src/renderer/img/powered_by_holochain.png');
const splashJs = fs.readFileSync(path.join(here, 'splash', 'splash.js'), 'utf-8');
for (const page of ['loading', 'enterPassword', 'setupPassword', 'setupPasswordOptional']) {
  const file = `src/renderer/${page}.html`;
  for (const id of ['id="app"', 'id="productName"', 'id="activity"'])
    if (!fs.readFileSync(file, 'utf-8').includes(id)) throw new Error(`kangaroo-patch: ${id} not found in ${file}`);
  edit(file, '</body>', () => `<script>\n${splashJs}</script>\n  </body>`);
}
edit('src/main/windows.ts', "backgroundColor: '#fbf9f7',", "backgroundColor: '#111111',");
// launch.ts: keep the opening window until the app window is on screen. Kangaroo closes it first and
// shows the app window only once its page has loaded, so for a while (minutes after an update)
// nothing or a black window was visible. The app page then says "Opening, please wait" itself.
// (Anchors without line breaks: Windows checkouts have CRLF.)
edit('src/main/launch.ts', '  if (splashscreenWindow) splashscreenWindow.close();', '');
edit('src/main/windows.ts', '    title: KANGAROO_CONFIG.productName,', "    title: KANGAROO_CONFIG.productName,\n    backgroundColor: '#111111',");
edit('src/main/launch.ts', '  return {',
  '  if (splashscreenWindow && !splashscreenWindow.isDestroyed()) splashscreenWindow.close();\n  return {');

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
  registerPcHistory();
  registerPcFarewell();
  ipcMain.handle('pc-net-get', () => pcNetInfo(BINARIES_DIRECTORY));
  ipcMain.handle('pc-net-set', (_e, n: PcNet) => {
    writePcNet(n);
    app.relaunch();
    app.exit(0);
  });
  ipcMain.handle('get-name-and-version', () => ({`);
// index.ts: one PeerCraft at a time. Two starts at once trip over each other (the second one fails
// on the logs folder) and would open the same data twice. A second start shows the open window.
edit('src/main/index.ts', 'const KANGAROO_FILESYSTEM = KangarooFileSystem.connect(',
  `if (!RUN_OPTIONS.profile) {
  if (!app.requestSingleInstanceLock()) process.exit(0);
  app.on('second-instance', () => {
    if (IS_APP_QUITTING) return app.relaunch(); // still closing: open again once it is done
    const win = MAIN_WINDOW ?? SPLASH_SCREEN_WINDOW;
    if (!win || win.isDestroyed()) return;
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  });
}

const KANGAROO_FILESYSTEM = KangarooFileSystem.connect(`);
// The seller's own shop on another computer (see pc-keys.ts): files wait for a start, go in place
// before the keystore opens, and the install reads the shop's history back from the network.
edit('src/main/index.ts', 'const KANGAROO_EMITTER = new KangarooEmitter();',
  'applyOrders(KANGAROO_FILESYSTEM.profileDataDir);\n\nconst KANGAROO_EMITTER = new KangarooEmitter();');
edit('src/main/index.ts', "  ipcMain.handle('get-name-and-version', () => ({",
  `  {
    const dir = KANGAROO_FILESYSTEM.profileDataDir;
    ipcMain.handle('pc-keys-pack', () => (HOLOCHAIN_MANAGER ? pack(dir, HOLOCHAIN_MANAGER.adminWebsocket, PC_HAPP_APP_ID) : null));
    ipcMain.handle('pc-keys-result', (_e, forget: boolean) => lastResult(dir, !!forget));
    ipcMain.handle('pc-keys-order', async (_e, bundle: unknown) => {
      if (!HOLOCHAIN_MANAGER) return 'bad';
      const r = await order(dir, HOLOCHAIN_MANAGER.adminWebsocket, PC_HAPP_APP_ID, bundle);
      // The window's own notes (localStorage) must be on disk before the app closes.
      if (r === 'ok') { _e.sender.session.flushStorageData(); setTimeout(() => { app.relaunch(); app.exit(0); }, 2000); }
      return r;
    });
  }
  ipcMain.handle('get-name-and-version', () => ({`);
edit('src/main/launch.ts', '  await holochainManager.installHappIfNecessary(',
  `  if (restoring(kangarooFs.profileDataDir) && splashscreenWindow)
    splashscreenWindow.webContents.send('loading-progress-update', 'Bringing your shop back...');
  await holochainManager.installHappIfNecessary(`);
edit('src/main/launch.ts', "import { createHappWindow } from './windows';", "import { createHappWindow } from './windows';\nimport { restoring } from './pc-keys';");
edit('src/main/holochainManager.ts', "import { app } from 'electron';", "import { app } from 'electron';\nimport { fail, finished, restoring, settle, wait } from './pc-keys';");
edit('src/main/holochainManager.ts', 'includes(HAPP_APP_ID)) return;', `includes(HAPP_APP_ID) && !restoring(this.fs.profileDataDir)) return;
    const back = restoring(this.fs.profileDataDir);
    if (back) {
      // A start that was cut short finds the app installed and only waits on.
      const dir = this.fs.profileDataDir;
      let ok = true;
      if (!installedApps.some((a) => a.installed_app_id === HAPP_APP_ID)) {
        await settle(dir);
        try {
          await this.adminWebsocket.installApp({
            agent_key: back, installed_app_id: HAPP_APP_ID, network_seed: networkSeed,
            source: { type: 'path', value: HAPP_PATH }, restore_from_dht: true,
          } as any);
        } catch (e) { ok = fail(dir, String((e as any)?.message ?? e)); }
      }
      if (ok) ok = await wait(dir, this.adminWebsocket, HAPP_APP_ID);
      if (ok) {
        try { await this.adminWebsocket.enableApp({ installed_app_id: HAPP_APP_ID }); } catch (e) { ok = fail(dir, String((e as any)?.message ?? e)); }
      }
      if (!ok) { // the next start has this computer's earlier data again
        app.relaunch();
        app.exit(0);
        return new Promise<void>(() => {});
      }
      finished(dir);
      this.installedApps = await this.adminWebsocket.listApps({});
      this.kangarooEmitter.emitHappInstalled();
      return;
    }`);
// index.ts: tell people about a new big version, which Kangaroo's own updater skips.
edit('src/main/index.ts', "    console.log('updateCheckResult: ', updateCheckResult);",
  "    console.log('updateCheckResult: ', updateCheckResult);\n    void offerBigUpdate();");
// filesystem.ts: a missing default logs folder is nothing to stop for.
edit('src/main/filesystem.ts', 'fs.rmdirSync(defaultLogsPath);',
  'try { fs.rmdirSync(defaultLogsPath); } catch (e) { console.warn("Default logs folder not removed: ", e); }');
const idx = fs.readFileSync('src/main/index.ts', 'utf-8');
fs.writeFileSync('src/main/index.ts',
  "import { pcNetInfo, writePcNet, PcNet } from './pc-network';\nimport { registerPcAi } from './pc-ai';\nimport { registerPcCarry } from './pc-carry';\nimport { registerPcHistory } from './pc-history';\nimport { registerPcFarewell } from './pc-farewell';\nimport { applyOrders, lastResult, order, pack } from './pc-keys';\nimport { HAPP_APP_ID as PC_HAPP_APP_ID } from './const';\nimport { offerBigUpdate } from './pc-update';\nimport { BINARIES_DIRECTORY as PC_BINARIES_DIRECTORY } from './const';\n" +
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
// preload: orders, messages and reviews kept between big versions (see pc-history.ts and ui/src/lib/history.ts).
fs.appendFileSync('src/preload/happ.ts', `
contextBridge.exposeInMainWorld('__PEERCRAFT_HISTORY__', {
  save: (text: string) => ipcRenderer.invoke('pc-history-save', text),
  lockable: () => ipcRenderer.invoke('pc-history-lockable'),
  list: () => ipcRenderer.invoke('pc-history-list'),
  get: (version: string) => ipcRenderer.invoke('pc-history-get', version),
  remove: (version: string) => ipcRenderer.invoke('pc-history-delete', version),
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
// preload: the same shop on another computer (see pc-keys.ts and ui/src/lib/samekey.ts).
fs.appendFileSync('src/preload/happ.ts', `
contextBridge.exposeInMainWorld('__PEERCRAFT_KEYS__', {
  pack: () => ipcRenderer.invoke('pc-keys-pack'),
  order: (bundle: unknown) => ipcRenderer.invoke('pc-keys-order', bundle),
  result: (forget: boolean) => ipcRenderer.invoke('pc-keys-result', forget),
});
`);
// preload: the farewell file the uninstallers send (see pc-farewell.ts and ui/src/lib/away.ts).
fs.appendFileSync('src/preload/happ.ts', `
contextBridge.exposeInMainWorld('__PEERCRAFT_FAREWELL__', {
  save: (v: { store: string; token: string }) => ipcRenderer.invoke('pc-farewell-save', v),
});
`);
console.log('kangaroo-patch: applied');
