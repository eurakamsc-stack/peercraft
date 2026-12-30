// "A new PeerCraft version is out" check for the Shop Manager home (UpdateBanner.svelte).
// Reads the newest release from peer-craft.com/api/latest (falls back to GitHub), so it
// follows every release by itself and never needs editing by hand.
import { SITE as SITE_URL } from "./site";

export type Os = "win" | "mac" | "linux";
export type Update = { latest: string; big: boolean };

const parse = (v: string) => (/^(\d+)\.(\d+)\.(\d+)$/.exec(v.trim().replace(/^v/, "")) ?? []).slice(1).map(Number);

// Same rule as Kangaroo: 0.x.y breaks on x, 1.x.y and later on the first number.
export const breaking = (v: string) => { const [a, b] = parse(v); return a === 0 ? `0.${b}` : String(a); };

export function compare(current: string, latest: string): Update | null {
  const c = parse(current), l = parse(latest);
  if (c.length !== 3 || l.length !== 3) return null;
  for (let i = 0; i < 3; i++) {
    if (l[i] > c[i]) return { latest: l.join("."), big: breaking(current) !== breaking(latest) };
    if (l[i] < c[i]) return null;
  }
  return null;
}

export function myOs(ua = navigator.userAgent): Os {
  return /Mac OS X|Macintosh/.test(ua) ? "mac" : /Linux|X11/.test(ua) && !/Android/.test(ua) ? "linux" : "win";
}

async function newest(): Promise<string | null> {
  const ask = async (url: string, pick: (j: any) => unknown) => {
    const r = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
    if (!r.ok) throw new Error(String(r.status));
    const v = String(pick(await r.json()) ?? "").replace(/^v/, "");
    if (!parse(v).length) throw new Error("no version");
    return v;
  };
  try { return await ask(SITE_URL + "/api/latest", j => j?.version); } catch {}
  try { return await ask("https://api.github.com/repos/eurakamsc-stack/peercraft/releases/latest", j => j?.tag_name); } catch {}
  return null;
}

export async function checkUpdate(current: string): Promise<Update | null> {
  const latest = await newest();
  return latest ? compare(current, latest) : null;
}
