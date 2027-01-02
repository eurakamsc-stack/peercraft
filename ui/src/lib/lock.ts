// Locks a backup file with the seller's own password (AES-GCM, key from PBKDF2-SHA256).
// A full backup holds buyers' addresses: someone who finds the file can't read it.
import { fromB64 as dec, toB64 as enc } from "./bytes";

export type Locked = { kind: "peercraft-locked-backup"; v: 1; salt: string; iv: string; data: string };
const ITER = 250_000;

async function keyOf(password: string, salt: Uint8Array<ArrayBuffer>) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: ITER, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
export async function lock(value: unknown, password: string): Promise<Locked> {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await keyOf(password, salt), new TextEncoder().encode(JSON.stringify(value))));
  return { kind: "peercraft-locked-backup", v: 1, salt: enc(salt), iv: enc(iv), data: enc(data) };
}
/** The unlocked value, or null when the password is wrong. */
export async function unlock(l: Locked, password: string): Promise<any | null> {
  try {
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: dec(l.iv) }, await keyOf(password, dec(l.salt)), dec(l.data));
    return JSON.parse(new TextDecoder().decode(plain));
  } catch { return null; }
}
export const isLocked = (x: any): x is Locked => x?.kind === "peercraft-locked-backup" && typeof x.data === "string";
