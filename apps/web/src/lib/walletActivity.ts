import { formatUnits, isAddress, type Address } from "viem";
import {
  ENGAGEMENT_ADDRESS,
  GIWA_EXPLORER,
  LAUNCH_FACTORY,
  WETH_ADDRESS,
} from "./addresses";

const EXPLORER_API = `${GIWA_EXPLORER}/api`;

export type WalletToken = {
  address: Address;
  name: string;
  symbol: string;
  decimals: number;
  balanceRaw: string;
};

export type WalletActivityItem = {
  hash: string;
  blockNumber: number;
  timestamp: number;
  from: Address;
  to: Address | null;
  valueWei: string;
  methodId: string;
  label: string;
  direction: "in" | "out" | "self" | "contract";
  success: boolean;
  isToken: boolean;
  tokenSymbol?: string;
  tokenValue?: string;
};

export type WalletStats = {
  address: Address;
  ethBalanceWei: string;
  txCount: number;
  successCount: number;
  failCount: number;
  uniqueCounterparties: number;
  firstSeen: number | null;
  lastSeen: number | null;
  launchpadTouches: number;
  engagementTouches: number;
  tokens: WalletToken[];
  activity: WalletActivityItem[];
};

type ExplorerTx = {
  hash: string;
  blockNumber: string;
  timeStamp: string;
  from: string;
  to: string;
  value: string;
  methodId?: string;
  input?: string;
  isError?: string;
  txreceipt_status?: string;
  functionName?: string;
};

type ExplorerTokenTx = ExplorerTx & {
  contractAddress: string;
  tokenSymbol?: string;
  tokenName?: string;
  tokenDecimal?: string;
};

type ExplorerToken = {
  contractAddress: string;
  name?: string;
  symbol?: string;
  decimals?: string;
  balance?: string;
};

async function explorerGet<T>(
  params: Record<string, string>,
): Promise<{ status: string; result: T; message?: string }> {
  const qs = new URLSearchParams(params);
  const res = await fetch(`${EXPLORER_API}?${qs}`, {
    next: { revalidate: 30 },
  });
  if (!res.ok) throw new Error(`Explorer HTTP ${res.status}`);
  return res.json() as Promise<{ status: string; result: T; message?: string }>;
}

function methodLabel(methodId: string, to: string | null): string {
  const id = (methodId || "").toLowerCase();
  const target = (to || "").toLowerCase();
  if (target === LAUNCH_FACTORY.toLowerCase()) return "Launchpad factory";
  if (target === ENGAGEMENT_ADDRESS.toLowerCase()) return "GM / GN";
  if (target === WETH_ADDRESS.toLowerCase()) {
    if (id === "0xd0e30db0") return "Wrap ETH";
    if (id === "0x2e1a7d4d") return "Unwrap WETH";
    if (id === "0xa9059cbb") return "WETH transfer";
    if (id === "0x095ea7b3") return "WETH approve";
    return "WETH";
  }
  if (id === "0xa9059cbb") return "Token transfer";
  if (id === "0x095ea7b3") return "Approve";
  if (id === "0xd0e30db0") return "Deposit";
  if (id === "0x2e1a7d4d") return "Withdraw";
  if (!id || id === "0x") return "Transfer";
  return `Call ${id.slice(0, 10)}`;
}

function directionFor(
  wallet: string,
  from: string,
  to: string | null,
): WalletActivityItem["direction"] {
  const w = wallet.toLowerCase();
  const f = from.toLowerCase();
  const t = (to || "").toLowerCase();
  if (f === w && t === w) return "self";
  if (f === w && t && t !== w) return "out";
  if (t === w && f !== w) return "in";
  return "contract";
}

export function normalizeAddress(input: string): Address | null {
  const trimmed = input.trim();
  if (!isAddress(trimmed)) return null;
  return trimmed as Address;
}

/** Server-safe aggregation from GIWA Blockscout + known app contracts. */
export async function fetchWalletStats(address: Address): Promise<WalletStats> {
  const wallet = address.toLowerCase();

  const [bal, txs, tokenTxs, tokens] = await Promise.all([
    explorerGet<string>({
      module: "account",
      action: "balance",
      address,
    }),
    explorerGet<ExplorerTx[] | string>({
      module: "account",
      action: "txlist",
      address,
      page: "1",
      offset: "40",
      sort: "desc",
    }),
    explorerGet<ExplorerTokenTx[] | string>({
      module: "account",
      action: "tokentx",
      address,
      page: "1",
      offset: "40",
      sort: "desc",
    }),
    explorerGet<ExplorerToken[] | string>({
      module: "account",
      action: "tokenlist",
      address,
    }),
  ]);

  const ethBalanceWei =
    bal.status === "1" && typeof bal.result === "string" ? bal.result : "0";

  const rawTxs = Array.isArray(txs.result) ? txs.result : [];
  const rawTokenTxs = Array.isArray(tokenTxs.result) ? tokenTxs.result : [];
  const rawTokens = Array.isArray(tokens.result) ? tokens.result : [];

  const nativeActivity: WalletActivityItem[] = rawTxs.map((tx) => {
    const methodId = (tx.methodId || tx.input?.slice(0, 10) || "0x").toLowerCase();
    const to = tx.to ? (tx.to as Address) : null;
    const success =
      tx.isError !== "1" && (tx.txreceipt_status == null || tx.txreceipt_status === "1");
    return {
      hash: tx.hash,
      blockNumber: Number(tx.blockNumber),
      timestamp: Number(tx.timeStamp) * 1000,
      from: tx.from as Address,
      to,
      valueWei: tx.value || "0",
      methodId,
      label: methodLabel(methodId, to),
      direction: directionFor(wallet, tx.from, to),
      success,
      isToken: false,
    };
  });

  const tokenActivity: WalletActivityItem[] = rawTokenTxs.map((tx) => {
    const to = tx.to ? (tx.to as Address) : null;
    const decimals = Number(tx.tokenDecimal || 18);
    let tokenValue = tx.value;
    try {
      const n = Number(formatUnits(BigInt(tx.value || "0"), decimals));
      tokenValue = Number.isFinite(n)
        ? n.toLocaleString(undefined, { maximumFractionDigits: 6 })
        : formatUnits(BigInt(tx.value || "0"), decimals);
    } catch {
      // keep raw
    }
    return {
      hash: tx.hash,
      blockNumber: Number(tx.blockNumber),
      timestamp: Number(tx.timeStamp) * 1000,
      from: tx.from as Address,
      to,
      valueWei: "0",
      methodId: "token",
      label: `${tx.tokenSymbol || "Token"} transfer`,
      direction: directionFor(wallet, tx.from, to),
      success: true,
      isToken: true,
      tokenSymbol: tx.tokenSymbol,
      tokenValue,
    };
  });

  const merged = [...nativeActivity, ...tokenActivity].sort(
    (a, b) => b.timestamp - a.timestamp,
  );
  // Dedupe identical hash+label pairs roughly
  const seen = new Set<string>();
  const activity = merged.filter((item) => {
    const key = `${item.hash}:${item.isToken ? item.tokenSymbol : "native"}:${item.direction}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 50);

  const successCount = nativeActivity.filter((t) => t.success).length;
  const failCount = nativeActivity.filter((t) => !t.success).length;
  const counterparties = new Set<string>();
  for (const tx of nativeActivity) {
    if (tx.from.toLowerCase() !== wallet) counterparties.add(tx.from.toLowerCase());
    if (tx.to && tx.to.toLowerCase() !== wallet) counterparties.add(tx.to.toLowerCase());
  }

  const launchpadTouches = nativeActivity.filter(
    (t) => t.to?.toLowerCase() === LAUNCH_FACTORY.toLowerCase(),
  ).length;
  const engagementTouches = nativeActivity.filter(
    (t) => t.to?.toLowerCase() === ENGAGEMENT_ADDRESS.toLowerCase(),
  ).length;

  const times = nativeActivity.map((t) => t.timestamp).filter((t) => t > 0);
  const firstSeen = times.length ? Math.min(...times) : null;
  const lastSeen = times.length ? Math.max(...times) : null;

  const tokenList: WalletToken[] = rawTokens
    .filter((t) => t.contractAddress && t.balance && t.balance !== "0")
    .slice(0, 24)
    .map((t) => ({
      address: t.contractAddress as Address,
      name: t.name || "Token",
      symbol: t.symbol || "???",
      decimals: Number(t.decimals || 18),
      balanceRaw: t.balance || "0",
    }));

  return {
    address,
    ethBalanceWei,
    txCount: nativeActivity.length,
    successCount,
    failCount,
    uniqueCounterparties: counterparties.size,
    firstSeen,
    lastSeen,
    launchpadTouches,
    engagementTouches,
    tokens: tokenList,
    activity,
  };
}
