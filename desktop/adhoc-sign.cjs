// macOS without an Apple certificate: seals the finished app with a local ("ad-hoc") signature.
// An unsealed app that was downloaded is reported as "damaged" on Apple silicon and can't be
// opened at all; a sealed one can be allowed under System Settings > Privacy & Security.
// electron-builder hook (afterPack), see signing-patch.mjs.
const { execFileSync } = require('node:child_process');
const { join } = require('node:path');

exports.default = async (context) => {
  if (context.electronPlatformName !== 'darwin') return;
  const app = join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`);
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', app], { stdio: 'inherit' });
  execFileSync('codesign', ['--verify', '--deep', '--strict', '--verbose=1', app], { stdio: 'inherit' });
  console.log('Sealed with an ad-hoc signature: ' + app);
};
