// Run from the kangaroo folder after `yarn setup`, before `yarn build` (every system).
// Makes removing PeerCraft tell peer-craft.com, so the seller's shop is hidden there at once
// (web/src/away.js). The app keeps { store, token } in <appData>/peercraft-farewell.json
// (desktop/pc-farewell.ts); the remove steps below send that file as it is, then delete it.
//
// Windows (NSIS): build/installer.nsh, which electron-builder picks up by itself, adds a
//   customUnInstall step. An app UPDATE also runs the old uninstaller; electron-builder then always
//   passes --updated (uninstallOldVersion in templates/nsis/include/installUtil.nsh, also when a
//   newer installer is run by hand), and ${isUpdated} skips the step. Sends with Windows' own
//   curl.exe (Windows 10 1803 and later), else PowerShell. No internet at that moment = nothing sent.
// Linux (.deb): the package's remove script (postrm) does the same for every user's file, only
//   on "remove" / "purge", never on "upgrade". The AppImage has no remove step.
// macOS: an app is removed by dragging it to the Trash; nothing runs, so nothing can be sent.
//   The app's "Close my shop" button covers it (ui/src/views/CloseShop.svelte).
import fs from 'fs';
import path from 'path';

const URL = 'https://peer-craft.com/api/shop/away';

fs.mkdirSync('build', { recursive: true });
if (fs.existsSync('build/installer.nsh')) throw new Error('farewell-patch: Kangaroo has its own build/installer.nsh now; merge by hand');
fs.writeFileSync('build/installer.nsh', `; PeerCraft: tell peer-craft.com that this computer's shop is gone (desktop/farewell-patch.mjs).
!macro customUnInstall
  \${ifNot} \${isUpdated}
    ExpandEnvStrings $R8 "%APPDATA%\\peercraft-farewell.json"
    \${if} \${FileExists} "$R8"
      DetailPrint "PeerCraft: hiding this computer's shop on peer-craft.com"
      nsExec::Exec '"$SYSDIR\\curl.exe" -s -f -m 15 -X POST -H "content-type: application/json" --data-binary "@$R8" ${URL}'
      Pop $R9
      \${if} $R9 != 0
        nsExec::Exec 'powershell.exe -NoProfile -NonInteractive -Command "Invoke-RestMethod -Method Post -ContentType application/json -TimeoutSec 15 -InFile $\\'$R8$\\' -Uri ${URL}"'
        Pop $R9
      \${endif}
      Delete "$R8"
    \${endif}
  \${endIf}
!macroend
`);

// The .deb remove script: electron-builder's own one (it removes the command link and the
// AppArmor profile) with ours after it. Inside a template, \${name} is an electron-builder macro,
// so the shell part below uses $var without braces.
const builtin = path.join('node_modules', 'app-builder-lib', 'templates', 'linux', 'after-remove.tpl');
if (!fs.existsSync(builtin)) throw new Error(`farewell-patch: ${builtin} not found (electron-builder moved it)`);
const ours = `
# PeerCraft: tell peer-craft.com that this computer's shop is gone (desktop/farewell-patch.mjs).
# Only when the package is removed, never during an upgrade ($1 = upgrade).
if [ "$1" = "remove" ] || [ "$1" = "purge" ]; then
  getent passwd | cut -d: -f6 | sort -u | while read -r home; do
    f="$home/.config/peercraft-farewell.json"
    [ -f "$f" ] || continue
    if command -v curl >/dev/null 2>&1; then
      curl -s -f -m 15 -X POST -H 'content-type: application/json' --data-binary "@$f" '${URL}' >/dev/null 2>&1 || true
    elif command -v wget >/dev/null 2>&1; then
      wget -q -T 15 -O /dev/null --header='content-type: application/json' --post-file="$f" '${URL}' || true
    elif command -v python3 >/dev/null 2>&1; then
      python3 -c 'import sys,urllib.request; urllib.request.urlopen(urllib.request.Request(sys.argv[2], data=open(sys.argv[1],"rb").read(), headers={"content-type":"application/json"}), timeout=15)' "$f" '${URL}' >/dev/null 2>&1 || true
    fi
    rm -f "$f"
  done
fi
`;
if (/\$\{/.test(ours)) throw new Error('farewell-patch: ${...} in the shell part would be read as a template macro');
fs.writeFileSync('build/pc-after-remove.tpl', fs.readFileSync(builtin, 'utf-8').replace(/\s*$/, '\n') + ours);

const tpl = 'templates/electron-builder-template.yml';
let y = fs.readFileSync(tpl, 'utf-8');
if (/^deb:/m.test(y)) throw new Error('farewell-patch: the template has a deb: block now; merge by hand');
y = y.replace(/\s*$/, '\n') + 'deb:\n  afterRemove: build/pc-after-remove.tpl\n';
fs.writeFileSync(tpl, y);
console.log('farewell-patch: applied');
