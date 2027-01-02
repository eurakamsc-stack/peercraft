// base64 for big data (whole shops: backups, recovery copies). `Uint8Array.from(atob(s), …)` first
// makes a list of every character and crashes the window above about 100 MB, so a loop is used.
export function fromB64(s: string): Uint8Array<ArrayBuffer> {
  const t = atob(s), out = new Uint8Array(t.length);
  for (let i = 0; i < t.length; i++) out[i] = t.charCodeAt(i);
  return out;
}
export function toB64(d: Uint8Array): string {
  let s = "";
  for (let i = 0; i < d.length; i += 0x8000) s += String.fromCharCode(...d.subarray(i, i + 0x8000));
  return btoa(s);
}
