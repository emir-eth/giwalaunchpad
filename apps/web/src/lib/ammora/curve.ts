import type { Address, PublicClient } from "viem";
import { erc20Abi, formatEther, formatUnits } from "viem";
import { FEE_POLICY, LAUNCH_FACTORY } from "../addresses";

export type CurveStats = {
  status: number;
  statusLabel: string;
  progressPct: number;
  quoteReserveEth: string;
  /** Numeric ETH raised — used for Hot sort. */
  raisedEth: number;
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

/**
 * Ammora V4 sqrtPrice is Q64.64 encoding of sqrt(rawQuote/rawBase)
 * (see portableSqrtPriceFromHumanPrice / encodePrice).
 * Returns whole-quote per whole-base (ETH per token when quote is WETH).
 */
export function priceEthFromSqrtPrice(
  sqrtPrice: bigint,
  baseDecimals = 18,
  quoteDecimals = 18,
): number | null {
  if (sqrtPrice <= 0n) return null;
  try {
    // price * 1e18 = sqrt^2 * 10^(18 + baseDec - quoteDec) / 2^128
    const scale = 18n;
    const exp = scale + BigInt(baseDecimals) - BigInt(quoteDecimals);
    if (exp < 0n) return null;
    const num = sqrtPrice * sqrtPrice * 10n ** exp;
    const den = 1n << 128n;
    const scaled = num / den;
    const price = Number(scaled) / 1e18;
    if (!Number.isFinite(price) || price <= 0) return null;
    return price;
  } catch {
    return null;
  }
}

export async function readCurveStats(params: {
  client: PublicClient;
  curve: Address;
  token: Address;
  decimals: number;
}): Promise<CurveStats> {
  const { client, curve, token, decimals } = params;
  const { AmmoraV4LaunchCurveClient } = await import("@ammora-protocol/sdk");
  const sdk = new AmmoraV4LaunchCurveClient(client, curve, {
    launchFactory: LAUNCH_FACTORY,
    feePolicy: FEE_POLICY,
  });

  const blockNumber = await client.getBlockNumber();
  const [state, progress, supply] = await Promise.all([
    sdk.getStateAtBlock(blockNumber),
    sdk.getMigrationProgressAtBlock(blockNumber).catch(() => null),
    client
      .readContract({
        abi: erc20Abi,
        address: token,
        functionName: "totalSupply",
      })
      .catch(() => 0n),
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

  const raisedEth = Number(formatEther(state.quoteReserve));
  // Must use the token's real decimals (Config #1 is 9, not 18).
  const priceEth = priceEthFromSqrtPrice(state.sqrtPrice, decimals, 18);

  let marketCapEth: number | null = null;
  if (priceEth !== null && supply > 0n) {
    const inCurve =
      state.baseReserve > supply ? supply : state.baseReserve;
    const circulating = supply - inCurve;
    const circNum = Number(formatUnits(circulating, decimals));
    if (Number.isFinite(circNum) && circNum > 0) {
      marketCapEth = priceEth * circNum;
    } else if (raisedEth > 0) {
      marketCapEth = raisedEth;
    }
  }

  return {
    status: state.status,
    statusLabel: STATUS_LABEL[state.status] ?? `Status ${state.status}`,
    progressPct,
    quoteReserveEth: formatEther(state.quoteReserve),
    raisedEth: Number.isFinite(raisedEth) ? raisedEth : 0,
    targetEth: formatEther(state.migrationQuoteThreshold),
    priceEth,
    marketCapEth,
    feeBps: state.currentFeeBps,
  };
}

export function formatEthCompact(value: number | null) {
  if (value === null || !Number.isFinite(value)) return "—";
  if (value >= 1000)
    return `${value.toLocaleString(undefined, { maximumFractionDigits: 0 })} ETH`;
  if (value >= 1)
    return `${value.toLocaleString(undefined, { maximumFractionDigits: 2 })} ETH`;
  if (value >= 0.0001)
    return `${value.toLocaleString(undefined, { maximumFractionDigits: 6 })} ETH`;
  return `${value.toExponential(2)} ETH`;
}

/** ETH price for one token (spot). */
export function formatTokenPrice(priceEth: number | null, _symbol?: string) {
  if (priceEth === null || !Number.isFinite(priceEth) || priceEth <= 0) return "—";
  // Keep tiny bonding-curve prices readable without float junk.
  if (priceEth >= 1) {
    return `${priceEth.toLocaleString(undefined, { maximumFractionDigits: 4 })} ETH`;
  }
  if (priceEth >= 0.0001) {
    return `${priceEth.toLocaleString(undefined, { maximumFractionDigits: 8 })} ETH`;
  }
  // e.g. 1e-9 → "0.000000001 ETH"
  const fixed = priceEth.toFixed(12).replace(/\.?0+$/, "");
  return `${fixed} ETH`;
}
