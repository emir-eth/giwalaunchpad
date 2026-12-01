import type { Address, PublicClient } from "viem";
import { erc20Abi, formatEther, formatUnits, parseEther } from "viem";
import { FEE_POLICY, LAUNCH_FACTORY } from "../addresses";

export type CurveStats = {
  status: number;
  statusLabel: string;
  progressPct: number;
  quoteReserveEth: string;
  targetEth: string;
  priceEth: number | null;
  marketCapEth: number | null;
  feeBps: number | null;
};

const STATUS_LABEL: Record<number, string> = {
  0: "Uninitialized",
  1: "Trading",
  2: "Ready to graduate",
  3: "Graduated",
};

export async function readCurveStats(params: {
  client: PublicClient;
  curve: Address;
  token: Address;
  decimals: number;
  /** Extra RPC-heavy price/MC quote. Off by default to avoid 429s. */
  withPrice?: boolean;
}): Promise<CurveStats> {
  const { client, curve, token, decimals, withPrice = false } = params;
  const { AmmoraV4LaunchCurveClient } = await import("@ammora-protocol/sdk");
  const sdk = new AmmoraV4LaunchCurveClient(client, curve, {
    launchFactory: LAUNCH_FACTORY,
    feePolicy: FEE_POLICY,
  });

  const blockNumber = await client.getBlockNumber();
  const [state, progress] = await Promise.all([
    sdk.getStateAtBlock(blockNumber),
    sdk.getMigrationProgressAtBlock(blockNumber).catch(() => null),
  ]);

  const progressPct = progress
    ? Math.min(100, Math.max(0, progress.progressBps / 100))
    : state.migrationQuoteThreshold > 0n
      ? Math.min(
          100,
          Number((state.quoteReserve * 10_000n) / state.migrationQuoteThreshold) /
            100,
        )
      : 0;

  let priceEth: number | null = null;
  let marketCapEth: number | null = null;

  if (withPrice && state.status === 1) {
    try {
      const supply = await client
        .readContract({
          abi: erc20Abi,
          address: token,
          functionName: "totalSupply",
        })
        .catch(() => 0n);
      const sampleIn = parseEther("0.01");
      const quote = await sdk.quoteExactInputAtBlock(sampleIn, false, blockNumber);
      if (quote.amountOut > 0n) {
        const tokensOut = Number(formatUnits(quote.amountOut, decimals));
        if (tokensOut > 0) {
          priceEth = 0.01 / tokensOut;
          const supplyNum = Number(formatUnits(supply, decimals));
          if (Number.isFinite(supplyNum) && supplyNum > 0) {
            marketCapEth = priceEth * supplyNum;
          }
        }
      }
    } catch {
      // leave empty on rate-limit / quote fail
    }
  }

  return {
    status: state.status,
    statusLabel: STATUS_LABEL[state.status] ?? `Status ${state.status}`,
    progressPct,
    quoteReserveEth: formatEther(state.quoteReserve),
    targetEth: formatEther(state.migrationQuoteThreshold),
    priceEth,
    marketCapEth,
    feeBps: state.currentFeeBps,
  };
}

export function formatEthCompact(value: number | null) {
  if (value === null || !Number.isFinite(value)) return "—";
  if (value >= 1000) return `${value.toLocaleString(undefined, { maximumFractionDigits: 0 })} ETH`;
  if (value >= 1) return `${value.toLocaleString(undefined, { maximumFractionDigits: 2 })} ETH`;
  if (value >= 0.0001) return `${value.toLocaleString(undefined, { maximumFractionDigits: 6 })} ETH`;
  return `${value.toExponential(2)} ETH`;
}
