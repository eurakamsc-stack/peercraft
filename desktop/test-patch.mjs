// Turns the PeerCraft build into "PeerCraft Test" (only in .github/workflows/desktop-test.yaml,
// on the "staging" branch; see docs/STAGING.md). Run from the Kangaroo folder, after the
// kangaroo.config.ts edits and BEFORE kangaroo-patch.mjs, which copies desktop/pc-*.ts.
//
// The test app installs next to the real PeerCraft and must never touch it:
//   - its own app id and name: own program folder, own data folder, own network
//     (Kangaroo names the network "<productName>-<breaking version>");
//   - its own files in the shared appData folder (shop copy, history key, network mode, AI key,
//     uninstall note): the real app's files are peercraft-*.json, the test app's peercraft-test-*;
//   - no automatic updates and no "big new version" notice (those read the REAL releases);
//   - its own port for the AI assistant, so both apps can run at once.
// The UI's site address (peer-craft.com -> test.peer-craft.com) is changed in the workflow.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const version = process.argv[2];
if (!version || !/^\d+\.\d+\.\d+-t[0-9a-f]{7}\.\d+$/.test(version)) throw new Error(`test-patch: bad version "${version}"`);

function edit(file, from, to, all = false) {
  const s = fs.readFileSync(file, 'utf-8');
  if (!s.includes(from)) throw new Error(`test-patch: "${from}" not found in ${file}`);
  fs.writeFileSync(file, all ? s.split(from).join(to) : s.replace(from, to));
}

// Kangaroo settings.
edit('kangaroo.config.ts', "appId: 'com.peercraft.app'", "appId: 'com.peercraft.test'");
edit('kangaroo.config.ts', "productName: 'PeerCraft'", "productName: 'PeerCraft Test'");
edit('kangaroo.config.ts', /version: '[^']*'/.exec(fs.readFileSync('kangaroo.config.ts', 'utf-8'))[0], `version: '${version}'`);
edit('kangaroo.config.ts', 'autoUpdates: true', 'autoUpdates: false');

// Our own main-process files (copied into Kangaroo by kangaroo-patch.mjs).
const RENAMED = ['pc-ai.ts', 'pc-carry.ts', 'pc-farewell.ts', 'pc-history.ts', 'pc-network.ts'];
for (const f of RENAMED) {
  const file = path.join(here, f);
  const s = fs.readFileSync(file, 'utf-8');
  const out = s.replace(/(['`]|\/\^)peercraft-/g, '$1peercraft-test-');
  if (out === s) throw new Error(`test-patch: no appData file name found in ${f}`);
  fs.writeFileSync(file, out);
}
edit(path.join(here, 'pc-ai.ts'), 'export const PC_AI_PORT = 47321;', 'export const PC_AI_PORT = 47322;');
edit(path.join(here, 'pc-update.ts'), 'export async function offerBigUpdate(): Promise<void> {', 'export async function offerBigUpdate(): Promise<void> {\n  return; // PeerCraft Test: never offer the real app');

// Check: nothing in those files still names a real appData file.
for (const f of RENAMED) {
  const s = fs.readFileSync(path.join(here, f), 'utf-8');
  const left = s.match(/(['`]|\/\^)peercraft-(?!test-)[a-z-]+/g);
  if (left) throw new Error(`test-patch: ${f} still uses ${left.join(', ')}`);
}
console.log(`test-patch: PeerCraft Test ${version} (com.peercraft.test)`);
