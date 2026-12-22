// PeerCraft big-version notice (copied into Kangaroo's src/main by kangaroo-patch.mjs).
// Kangaroo only installs updates of the same breaking version (0.8.x), so a new big version
// (0.9.0) would never be offered. This looks for one and sends the person to the download;
// the installer replaces the app and pc-carry.ts puts the shop back.
import { app, dialog, shell } from 'electron';
import semver from 'semver';

const LATEST = 'https://api.github.com/repos/eurakamsc-stack/peercraft/releases/latest';
const OS: Record<string, string> = { darwin: 'mac', linux: 'linux' };

export function isBigUpdate(current: string, latest: string): boolean {
  if (!semver.valid(current) || !semver.valid(latest) || semver.prerelease(latest)) return false;
  return semver.gt(latest, current) && !semver.satisfies(latest, `^${current}`);
}

export async function offerBigUpdate(): Promise<void> {
  try {
    const res = await fetch(LATEST, {
      headers: { accept: 'application/vnd.github+json', 'user-agent': 'peercraft-app' },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return;
    const latest = String((await res.json()).tag_name ?? '').replace(/^v/, '');
    if (!isBigUpdate(app.getVersion(), latest)) return;
    const tr = app.getLocale().startsWith('tr');
    const { response } = await dialog.showMessageBox({
      type: 'info',
      title: 'PeerCraft',
      buttons: tr ? ['Sonra', 'İndir'] : ['Later', 'Download'],
      defaultId: 1,
      cancelId: 0,
      message: tr ? `PeerCraft'ın büyük bir yeni sürümü var (${latest}).` : `A big new version of PeerCraft is available (${latest}).`,
      detail: tr
        ? 'İndir, PeerCraft\'ı kapat ve inen dosyayı aç. Eskisini silme: dükkânın ve ürünlerin yeni sürüme taşınır.'
        : 'Download it, close PeerCraft and open the downloaded file. Do not remove the old one first: your shop and listings move to the new version.',
    });
    if (response === 1) await shell.openExternal(`https://peer-craft.com/download?os=${OS[process.platform] ?? 'win'}`);
  } catch (e) {
    console.warn('Big update check failed: ', e);
  }
}
