import { formatEther, formatUnits, type Address } from "viem";

export function shortAddress(address?: Address | string | null) {
  if (!address) return "—";
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export function formatEth(value: bigint, digits = 5) {
  const n = Number(formatEther(value));
  if (!Number.isFinite(n)) return formatEther(value);
  return n.toLocaleString(undefined, {
    maximumFractionDigits: digits,
  });
}

export function formatToken(value: bigint, decimals: number, digits = 4) {
  const n = Number(formatUnits(value, decimals));
  if (!Number.isFinite(n)) return formatUnits(value, decimals);
  return n.toLocaleString(undefined, {
    maximumFractionDigits: digits,
  });
}

export function explorerTx(hash: string) {
  return `https://sepolia-explorer.giwa.io/tx/${hash}`;
}

export function explorerAddress(address: string) {
  return `https://sepolia-explorer.giwa.io/address/${address}`;
}
