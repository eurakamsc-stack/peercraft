// Windows only, run from the kangaroo folder. Ships Microsoft's C runtime (vcruntime140.dll)
// inside the app, so PeerCraft opens on a fresh Windows computer without the
// "Visual C++ Redistributable" installed.
//
// Why: holochain.exe, lair-keystore.exe, kitsune2-bootstrap-srv.exe and Kangaroo's
// hc-spin-rust-utils .node module are built with MSVC and import VCRUNTIME140.dll.
// Windows 10/11 always have the rest (the api-ms-win-crt-* "Universal C runtime"), but not
// this file. Without it the app stops at start with "A JavaScript error occurred in the main
// process ... The specified module could not be found ... hc-spin-rust-utils.win32-x64-msvc.node".
// Microsoft allows copying these files next to the program that uses them ("app-local").
//
// Windows looks for a program's DLLs in the program's own folder first. A .node module is
// loaded with LOAD_WITH_ALTERED_SEARCH_PATH, so its DLLs are looked for in the module's own
// folder, not next to PeerCraft.exe. So a copy goes to each place:
//   - next to com.peercraft.app.exe       (win.extraFiles from win-runtime/)
//   - next to holochain / lair / bootstrap (resources/bins, unpacked from the asar)
//   - next to hc-spin-rust-utils .node     (its node_modules folder, unpacked from the asar)
//
//   node win-runtime.mjs          after `yarn setup`, before `yarn build`
//   node win-runtime.mjs --check  after electron-builder: fails if a copy is missing
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';

const DLLS = ['vcruntime140.dll', 'vcruntime140_1.dll'];
const NODE_PKG = 'node_modules/@holochain/hc-spin-rust-utils-win32-x64-msvc';
const PLACES = ['win-runtime', 'resources/bins', NODE_PKG];

if (process.argv.includes('--check')) {
  const root = 'dist/win-unpacked';
  const unpacked = path.join(root, 'resources/app.asar.unpacked');
  const want = [root, path.join(unpacked, 'resources/bins'), path.join(unpacked, NODE_PKG)];
  let ok = true;
  for (const dir of want) {
    for (const dll of DLLS) {
      const f = path.join(dir, dll);
      const there = fs.existsSync(f);
      console.log(`${there ? 'ok     ' : 'MISSING'} ${f}`);
      ok &&= there;
    }
  }
  if (!fs.readdirSync(path.join(unpacked, NODE_PKG)).some((f) => f.endsWith('.node'))) {
    console.log(`MISSING the .node module in ${path.join(unpacked, NODE_PKG)}`);
    ok = false;
  }
  if (!ok) throw new Error('win-runtime: the C runtime is not next to every program that needs it');
  process.exit(0);
}

// The redistributable copies that come with Visual Studio on the build machine.
function redistDir() {
  const vswhere = 'C:/Program Files (x86)/Microsoft Visual Studio/Installer/vswhere.exe';
  const vs = execFileSync(vswhere, ['-latest', '-products', '*', '-property', 'installationPath'])
    .toString()
    .trim();
  const msvc = path.join(vs, 'VC/Redist/MSVC');
  const versions = fs
    .readdirSync(msvc)
    .filter((v) => /^\d+\.\d+\.\d+$/.test(v))
    .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
  for (const v of versions) {
    const x64 = path.join(msvc, v, 'x64');
    if (!fs.existsSync(x64)) continue;
    const crt = fs.readdirSync(x64).find((d) => /^Microsoft\.VC\d+\.CRT$/.test(d));
    if (crt && DLLS.every((dll) => fs.existsSync(path.join(x64, crt, dll)))) return path.join(x64, crt);
  }
  throw new Error(`win-runtime: no x64 Microsoft.VC*.CRT folder with ${DLLS.join(', ')} under ${msvc}`);
}

const from = redistDir();
console.log(`win-runtime: copying ${DLLS.join(', ')} from ${from}`);
for (const dir of PLACES) {
  if (dir !== 'win-runtime' && !fs.existsSync(dir)) throw new Error(`win-runtime: ${dir} not found (run after yarn setup)`);
  fs.mkdirSync(dir, { recursive: true });
  for (const dll of DLLS) fs.copyFileSync(path.join(from, dll), path.join(dir, dll));
}

// electron-builder: put win-runtime/ next to the .exe, and keep the .node module's folder
// outside the asar archive (a DLL inside the archive can't be loaded). Written into the
// template, because `yarn build` regenerates electron-builder.yml from it.
const tpl = 'templates/electron-builder-template.yml';
let s = fs.readFileSync(tpl, 'utf-8');
if (!/^asarUnpack:\r?\n  - resources\/\*\*\r?\n/m.test(s)) throw new Error(`win-runtime: asarUnpack anchor not found in ${tpl}`);
if (!/^win:\r?\n/m.test(s)) throw new Error(`win-runtime: "win:" anchor not found in ${tpl}`);
s = s.replace(/^(asarUnpack:\r?\n  - resources\/\*\*)(\r?\n)/m, `$1$2  - ${NODE_PKG}/**$2`);
s = s.replace(
  /^win:(\r?\n)/m,
  `win:$1  extraFiles:$1    - from: win-runtime$1      to: .$1      filter: ['*.dll']$1`,
);
fs.writeFileSync(tpl, s);
console.log(s.split(/\r?\n/).filter((l) => /asarUnpack|resources\/\*\*|hc-spin|win:|extraFiles|win-runtime|to: \.|filter/.test(l)).join('\n'));
