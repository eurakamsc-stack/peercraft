import { writable } from "svelte/store";

export type Theme = "system" | "light" | "dark";
const KEY = "peercraft.theme";
const read = (): Theme => { try { const v = localStorage.getItem(KEY); return v === "light" || v === "dark" ? v : "system"; } catch { return "system"; } };
export const theme = writable<Theme>(read());
/** Read the choice again (the browser version gets the seller's settings after this file is loaded). */
export const refreshTheme = () => theme.set(read());
const mq = typeof matchMedia === "function" ? matchMedia("(prefers-color-scheme: dark)") : null;
export const isDark = (v: Theme) => v === "dark" || (v === "system" && !!mq?.matches);
function apply(v: Theme) { document.documentElement.dataset.theme = isDark(v) ? "dark" : "light"; }
theme.subscribe((v) => { apply(v); try { localStorage.setItem(KEY, v); } catch {} });
mq?.addEventListener?.("change", () => { let v: Theme = "system"; theme.update((x) => (v = x)); apply(v); });
