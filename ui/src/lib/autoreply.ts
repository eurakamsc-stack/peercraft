// Automatic answer while the shop is on vacation: each person who writes gets it once per
// vacation. Sent by this app, so only while it is open. Settings > Options > Vacation mode.
import { b64, sameHash, type Api, type ChatMessage, type Store } from "./api";

export type VacReply = { on: boolean; text: string };
const SET = "peercraft.vacReply", SENT = "peercraft.vacReplied";
/** The vacation the answers belong to: when it was noticed (microseconds) and who has had one. */
type Sent = { since: number; to: string[] };
const read = <T,>(k: string): T | null => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } };

export const vacReply = (): VacReply => ({ on: false, text: "", ...read<VacReply>(SET) });
export const saveVacReply = (v: VacReply) => localStorage.setItem(SET, JSON.stringify(v));

/** Not on vacation, or the answer is off: the next vacation starts a new list of people. */
export const forgetVacation = () => localStorage.removeItem(SENT);

/** Who should get the answer now: people with a new message since the vacation began who have had none. */
export function waiting(msgs: ChatMessage[], me: Uint8Array, sent: Sent): ChatMessage[] {
  const out = new Map<string, ChatMessage>();
  for (const m of msgs) {
    const k = b64(m.from);
    if (!sameHash(m.from, me) && m.time > sent.since && !sent.to.includes(k)) out.set(k, m);
  }
  return [...out.values()];
}

let busy = false;
/** Call with every check for new messages; `fallback` is used when the seller typed no text. */
export async function answerOnVacation(api: Api, store: Store | null, msgs: ChatMessage[], fallback: string) {
  if (busy) return;
  const set = vacReply();
  if (!store?.vacation || !set.on) { forgetVacation(); return; }
  busy = true;
  try {
    const sent: Sent = read<Sent>(SENT) ?? { since: Date.now() * 1000, to: [] };
    localStorage.setItem(SENT, JSON.stringify(sent));
    const text = (set.text.trim() || store.vacation_note?.trim() || fallback).slice(0, 2000);
    for (const m of waiting(msgs, api.me(), sent)) {
      // Noted first: a person must never get it twice.
      sent.to.push(b64(m.from));
      localStorage.setItem(SENT, JSON.stringify(sent));
      await api.sendMessage(m.from, text, m.about).catch(() => {});
    }
  } finally { busy = false; }
}
