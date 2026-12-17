// Minimal ERC-20 helpers with no extra dependencies.
import type { NetSettings } from "./settings";

const TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";

export const isAddress = (s: string) => /^0x[0-9a-fA-F]{40}$/.test(s.trim());
export const isTxHash = (s: string) => /^0x[0-9a-fA-F]{64}$/.test(s.trim());

/** "1200.5" -> 1200500000000000000000n (for 18 decimals). */
export function toUnits(amount: string, decimals: number): bigint {
  const [w, f = ""] = amount.trim().split(".");
  if (!/^\d+$/.test(w) || !/^\d*$/.test(f) || f.length > decimals) throw new Error("Bad amount");
  return BigInt(w) * 10n ** BigInt(decimals) + BigInt((f + "0".repeat(decimals)).slice(0, decimals) || "0");
}

/** 1200500000000000000000n -> "1200.5" (for 18 decimals). */
export function fromUnits(v: bigint, decimals: number): string {
  const base = 10n ** BigInt(decimals);
  const w = v / base, f = (v % base).toString().padStart(decimals, "0").replace(/0+$/, "");
  return f ? `${w}.${f}` : `${w}`;
}

/** What the buyer pays: price × quantity + shipping (all in HOT). */
export function orderTotal(price: string, quantity = 1, shipping = "", decimals = 18): string {
  const units = toUnits(price || "0", decimals) * BigInt(Math.max(1, quantity)) + toUnits(shipping || "0", decimals);
  return fromUnits(units, decimals);
}

const pad = (hex: string) => hex.replace(/^0x/, "").toLowerCase().padStart(64, "0");

async function rpc(url: string, method: string, params: unknown[]) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const body = await res.json();
  if (body.error) throw new Error(body.error.message || "RPC error");
  return body.result;
}

export type PaymentCheck =
  | { ok: true }
  | { ok: false; pending?: boolean; reason: string };

/** Check on-chain that `tx` moved at least `amount` tokens from `from` to `to`. */
export async function checkPayment(
  net: NetSettings,
  tx: string,
  from: string,
  to: string,
  amount: string,
): Promise<PaymentCheck> {
  if (!net.token) return { ok: false, reason: "No token contract configured" };
  const receipt = await rpc(net.rpc, "eth_getTransactionReceipt", [tx]);
  if (!receipt) return { ok: false, pending: true, reason: "Transaction not confirmed yet" };
  if (receipt.status !== "0x1") return { ok: false, reason: "Transaction failed on chain" };
  const want = toUnits(amount, net.decimals);
  let paid = 0n;
  for (const log of receipt.logs || []) {
    if (log.address?.toLowerCase() !== net.token.toLowerCase()) continue;
    if (log.topics?.[0] !== TRANSFER_TOPIC) continue;
    if (log.topics[1]?.toLowerCase() !== "0x" + pad(from)) continue;
    if (log.topics[2]?.toLowerCase() !== "0x" + pad(to)) continue;
    paid += BigInt(log.data);
  }
  if (paid === 0n) return { ok: false, reason: "No HOT transfer from the buyer to this store" };
  if (paid < want) return { ok: false, reason: "Paid amount is lower than the price" };
  return { ok: true };
}

// ---- Browser wallet (MetaMask), only present when the UI runs in a normal browser ----
type Eip1193 = { request(a: { method: string; params?: unknown[] }): Promise<any> };
export const injected = (): Eip1193 | undefined => (globalThis as any).ethereum;

export async function connectWallet(): Promise<string> {
  const eth = injected();
  if (!eth) throw new Error("No browser wallet found");
  const [acct] = await eth.request({ method: "eth_requestAccounts" });
  return acct;
}

export async function payWithWallet(net: NetSettings, from: string, to: string, amount: string) {
  const eth = injected();
  if (!eth) throw new Error("No browser wallet found");
  const chain = await eth.request({ method: "eth_chainId" });
  if (chain !== net.chainId) {
    await eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId: net.chainId }] });
  }
  const value = toUnits(amount, net.decimals);
  const data = "0xa9059cbb" + pad(to) + pad(value.toString(16));
  return (await eth.request({
    method: "eth_sendTransaction",
    params: [{ from, to: net.token, data }],
  })) as string;
}
