// Card payments with the exact amount: the shop connects its own Stripe account to PeerCraft
// (see web/src/stripeconnect.js). The money goes straight to the shop; PeerCraft takes nothing.
import { moveSecret } from "./movekey";
const SITE = "https://peer-craft.com";

/** A shop with Stripe connected needs no card link of its own: this one (its page on the website,
 *  where buyers pay by card) is saved in its place, so that the card option shows. */
export const sitePayLink = (storeId: string) => `${SITE}/shop/s/${storeId}?pay=card`;
export const isSitePayLink = (link: string | undefined) => !!link && link.startsWith(`${SITE}/shop/s/`);

export type StripeStatus = { ready: boolean; connected: boolean };

export async function stripeStatus(storeId: string): Promise<StripeStatus | null> {
  try {
    const r = await fetch(`${SITE}/api/stripe/connect/${encodeURIComponent(storeId)}`, { cache: "no-store" });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}
/** Opens Stripe's "connect your account" page in the browser. */
export async function stripeConnect(storeId: string): Promise<boolean> {
  try {
    const r = await fetch(`${SITE}/api/stripe/connect/begin`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ store: storeId, secret: moveSecret() }) });
    const j = await r.json();
    if (!r.ok || !/^https:\/\/connect\.stripe\.com\//.test(j.url || "")) return false;
    window.open(j.url, "_blank", "noopener");
    return true;
  } catch { return false; }
}
export async function stripeDisconnect(storeId: string): Promise<boolean> {
  try {
    const r = await fetch(`${SITE}/api/stripe/connect/disconnect`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ store: storeId, secret: moveSecret() }) });
    return r.ok;
  } catch { return false; }
}
/** Which of my website orders (by web_ref) has Stripe confirmed as paid? null = could not ask. */
export async function stripePaid(storeId: string, refs: string[]): Promise<{ connected: boolean; paid: string[] } | null> {
  const out = { connected: false, paid: [] as string[] };
  try {
    for (let i = 0; i < Math.max(refs.length, 1); i += 40) {
      const r = await fetch(`${SITE}/api/stripe/paid-orders`, { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ store: storeId, secret: moveSecret(), refs: refs.slice(i, i + 40) }) });
      if (!r.ok) return null;
      const j = await r.json();
      out.connected = !!j.connected; out.paid.push(...(j.paid ?? []));
    }
    return out;
  } catch { return null; }
}
