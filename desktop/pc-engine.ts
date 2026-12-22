// PeerCraft engine updates (copied into Kangaroo's src/main by kangaroo-patch.mjs).
// A newer Holochain changes its data files in a way the older one cannot read back. Before the
// first start of a new engine, the shop's data and keys are copied next to the originals, so an
// update can be undone. The copy is removed after 30 days.
import fs from 'fs';
import path from 'path';
import { KANGAROO_CONFIG } from './const';

const KEEP_MS = 30 * 86400_000;

export function keepDataBeforeNewEngine(dataDir: string) {
  const version = KANGAROO_CONFIG.bins.holochainVersion;
  const marker = path.join(dataDir, '.engine-version');
  try {
    for (const name of fs.readdirSync(dataDir)) {
      const at = Number(/^before-engine-.*-(\d+)$/.exec(name)?.[1]);
      if (at && Date.now() - at > KEEP_MS) fs.rmSync(path.join(dataDir, name), { recursive: true, force: true });
    }
    const last = fs.existsSync(marker) ? fs.readFileSync(marker, 'utf-8').trim() : '';
    if (last === version) return;
    if (fs.existsSync(path.join(dataDir, 'keystore', 'lair-keystore-config.yaml'))) {
      const copy = path.join(dataDir, `before-engine-${version}-${Date.now()}`);
      for (const dir of ['keystore', 'conductor'])
        fs.cpSync(path.join(dataDir, dir), path.join(copy, dir), {
          recursive: true,
          filter: (src) => { const s = fs.lstatSync(src); return s.isFile() || s.isDirectory(); }, // no sockets
        });
      console.log('Kept a copy of the data from before the engine update: ', copy);
    }
  } catch (e) {
    console.error('Could not copy the data before the engine update: ', e);
  }
  try { fs.writeFileSync(marker, version); } catch { /* try again next start */ }
}
