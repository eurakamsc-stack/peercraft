// Payment network settings. Defaults: HOT on Ethereum mainnet.
export type NetSettings = {
  label: string;
  chainId: string; // hex, e.g. "0x1"
  token: string; // ERC-20 contract address
  rpc: string; // public JSON-RPC endpoint used to check payments
  explorer: string; // tx link prefix
  decimals: number;
};

export const MAINNET: NetSettings = {
  label: "Ethereum mainnet (HOT)",
  chainId: "0x1",
  token: "0x6c6EE5e31d828De241282B9606C8e98Ea48526E2",
  rpc: "https://ethereum-rpc.publicnode.com",
  explorer: "https://etherscan.io/tx/",
  decimals: 18,
};

export const SEPOLIA: NetSettings = {
  label: "Sepolia test network",
  chainId: "0xaa36a7",
  token: "",
  rpc: "https://ethereum-sepolia-rpc.publicnode.com",
  explorer: "https://sepolia.etherscan.io/tx/",
  decimals: 18,
};

const KEY = "peercraft.net";

export function loadNet(): NetSettings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...MAINNET, ...JSON.parse(raw) };
  } catch {}
  return MAINNET;
}

export function saveNet(n: NetSettings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(n));
  } catch {}
}
