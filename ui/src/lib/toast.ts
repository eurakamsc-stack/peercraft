// A small "✓ Saved" note after the person saves something (any write they started with a click).
import { writable } from "svelte/store";

export const toast = writable("");
let lastClick = 0, timer: ReturnType<typeof setTimeout> | undefined;
if (typeof window !== "undefined") window.addEventListener("pointerdown", () => (lastClick = Date.now()), true);
if (typeof window !== "undefined") window.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") lastClick = Date.now(); }, true);

/** Show the note if the person clicked within the last few seconds (background saves stay quiet). */
export function saved(text = "saved") {
  if (Date.now() - lastClick > 15000) return;
  toast.set(text);
  clearTimeout(timer);
  timer = setTimeout(() => toast.set(""), 2600);
}

const READS = /^(get_|list_|web_|my_|search|all_|find|latest|count|is_|has_|read_|fetch|query|check|who|dna|info|stats|status)/;
export const isWrite = (fn: string) => !READS.test(fn);

// Settings kept on this computer: a save of these right after a click counts too.
const KEYS = new Set(["peercraft.shipProfiles", "peercraft.schedule", "peercraft.shipProfileOf", "peercraft.savedReplies", "peercraft.orderStages", "peercraft.currency"]);
if (typeof localStorage !== "undefined") {
  const orig = localStorage.setItem.bind(localStorage);
  localStorage.setItem = (k: string, v: string) => { const before = localStorage.getItem(k); orig(k, v); if (KEYS.has(k) && before !== v) saved(); };
}
