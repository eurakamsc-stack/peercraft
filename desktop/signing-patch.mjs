// Turns on code signing in the Kangaroo build when the signing secrets exist.
// Without secrets nothing changes and the installers stay unsigned (as before).
//
// Windows: Azure Artifact Signing (electron-builder win.azureSignOptions).
//   Secrets: AZURE_TENANT_ID, AZURE_CLIENT_ID, AZURE_CLIENT_SECRET (an app registration
//   with the "Artifact Signing Certificate Profile Signer" role), AZURE_SIGN_ENDPOINT
//   (e.g. https://eus.codesigning.azure.net), AZURE_SIGN_ACCOUNT, AZURE_SIGN_PROFILE,
//   AZURE_SIGN_PUBLISHER (the name on the certificate, exactly).
// macOS: Developer ID certificate + notarization.
//   Secrets: CSC_LINK (base64 .p12), CSC_KEY_PASSWORD, APPLE_ID,
//   APPLE_APP_SPECIFIC_PASSWORD, APPLE_TEAM_ID.
// Run from the kangaroo folder: node ../src/desktop/signing-patch.mjs
import { copyFileSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';

const file = 'templates/electron-builder-template.yml';
let yml = readFileSync(file, 'utf8');
const env = process.env;
const has = (...names) => names.every((n) => (env[n] || '').trim() !== '');
const q = (s) => JSON.stringify(String(s).trim());
const out = [];

if (process.platform === 'win32' && has('AZURE_TENANT_ID', 'AZURE_CLIENT_ID', 'AZURE_CLIENT_SECRET',
  'AZURE_SIGN_ENDPOINT', 'AZURE_SIGN_ACCOUNT', 'AZURE_SIGN_PROFILE', 'AZURE_SIGN_PUBLISHER')) {
  if (!/^win:\s*$/m.test(yml)) throw new Error('no "win:" block in ' + file);
  yml = yml.replace(/^win:\s*$/m, [
    'win:',
    '  azureSignOptions:',
    `    publisherName: ${q(env.AZURE_SIGN_PUBLISHER)}`,
    `    endpoint: ${q(env.AZURE_SIGN_ENDPOINT)}`,
    `    codeSigningAccountName: ${q(env.AZURE_SIGN_ACCOUNT)}`,
    `    certificateProfileName: ${q(env.AZURE_SIGN_PROFILE)}`,
  ].join('\n'));
  out.push('windows');
}

if (process.platform === 'darwin' && has('CSC_LINK', 'CSC_KEY_PASSWORD', 'APPLE_ID',
  'APPLE_APP_SPECIFIC_PASSWORD', 'APPLE_TEAM_ID')) {
  if (!/^\s*notarize: false\s*$/m.test(yml)) throw new Error('no "notarize: false" in ' + file);
  yml = yml.replace(/^(\s*)notarize: false\s*$/m, '$1notarize: true\n$1hardenedRuntime: true\n$1entitlements: build/entitlements.mac.plist');
  out.push('mac');
} else if (process.platform === 'darwin' && env.GITHUB_ENV) {
  // No certificate: don't let electron-builder pick up a random identity.
  appendFileSync(env.GITHUB_ENV, 'CSC_IDENTITY_AUTO_DISCOVERY=false\n');
  // Seal the app so that a Mac can open it after the person allows it (see adhoc-sign.cjs).
  copyFileSync(new URL('./adhoc-sign.cjs', import.meta.url), 'build/adhoc-sign.cjs');
  if (!/^asarUnpack:/m.test(yml)) throw new Error('no "asarUnpack:" in ' + file);
  yml = yml.replace(/^asarUnpack:/m, 'afterPack: ./build/adhoc-sign.cjs\nasarUnpack:');
}

writeFileSync(file, yml);
console.log(out.length ? `Code signing ON for: ${out.join(', ')}` : 'Code signing OFF (no secrets for this OS)');
