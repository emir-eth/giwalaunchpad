import type { Address, Hash, PublicClient, WalletClient } from "viem";
import { encodeFunctionData, erc20Abi, maxUint256 } from "viem";
import { FEE_POLICY, LAUNCH_FACTORY, WETH_ADDRESS } from "../addresses";

const wethAbi = [
  ...erc20Abi,
  {
    type: "function",
    name: "deposit",
    stateMutability: "payable",
    inputs: [],
    outputs: [],
  },
  {
    type: "function",
    name: "withdraw",
    stateMutability: "nonpayable",
    inputs: [{ name: "wad", type: "uint256" }],
    outputs: [],
  },
] as const;

export type LaunchSwapQuote = {
  amountIn: bigint;
  amountOut: bigint;
  amountLeft: bigint;
  minimumAmountOut: bigint;
  /** false = buy token with WETH/ETH; true = sell token for WETH/ETH */
  baseForQuote: boolean;
};

async function curveClient(client: PublicClient, curve: Address) {
  const { AmmoraV4LaunchCurveClient } = await import("@ammora-protocol/sdk");
  return new AmmoraV4LaunchCurveClient(client, curve, {
    launchFactory: LAUNCH_FACTORY,
    feePolicy: FEE_POLICY,
  });
}

/**
 * Quote a V4 launch-curve swap.
 * Avoid AmmoraSwapClient native path — V4 pools fail
 * `requireALCSegmentedSource` on the native execution registry.
 */
export async function quoteLaunchSwap(params: {
  client: PublicClient;
  curve: Address;
  /** Buy token with ETH/WETH when true. */
  buying: boolean;
  amountIn: bigint;
  slippageBps?: number;
}): Promise<LaunchSwapQuote> {
  const sdk = await curveClient(params.client, params.curve);
  const baseForQuote = !params.buying;
  const quote = await sdk.quoteExactInput(params.amountIn, baseForQuote);
  const bps = BigInt(params.slippageBps ?? 100);
  const minimumAmountOut = quote.amountOut - (quote.amountOut * bps) / 10_000n;
  return {
    amountIn: quote.amountIn,
    amountOut: quote.amountOut,
    amountLeft: quote.amountLeft,
    minimumAmountOut: minimumAmountOut < 0n ? 0n : minimumAmountOut,
    baseForQuote,
  };
}

async function ensureAllowance(params: {
  client: PublicClient;
  wallet: WalletClient;
  account: Address;
  token: Address;
  spender: Address;
  amount: bigint;
  onStatus?: (s: string) => void;
}) {
  const allowance = await params.client.readContract({
    address: params.token,
    abi: erc20Abi,
    functionName: "allowance",
    args: [params.account, params.spender],
  });
  if (allowance >= params.amount) return;

  params.onStatus?.("Confirm in wallet…");
  const hash = await params.wallet.writeContract({
    account: params.account,
    chain: params.wallet.chain,
    address: params.token,
    abi: erc20Abi,
    functionName: "approve",
    args: [params.spender, maxUint256],
  });
  await params.client.waitForTransactionReceipt({ hash });
}

/**
 * Buy with native ETH (wrap → V4 curve) or sell token for ETH (curve → unwrap).
 */
export async function executeLaunchSwap(params: {
  client: PublicClient;
  wallet: WalletClient;
  account: Address;
  curve: Address;
  buying: boolean;
  amountIn: bigint;
  recipient?: Address;
  slippageBps?: number;
  onStatus?: (s: string) => void;
}): Promise<{ hash: Hash; quote: LaunchSwapQuote }> {
  const {
    classifyAmmoraV4ExactInputFill,
  } = await import("@ammora-protocol/sdk");
  const sdk = await curveClient(params.client, params.curve);
  const recipient = params.recipient ?? params.account;
  const slippageBps = params.slippageBps ?? 100;
  const deadline = BigInt(Math.floor(Date.now() / 1000) + 600);
  const baseForQuote = !params.buying;

  const rawQuote = await sdk.quoteExactInput(params.amountIn, baseForQuote);
  const fill = classifyAmmoraV4ExactInputFill(rawQuote, baseForQuote);
  const allowPartialFill = fill.allowPartialFill;

  const planned = await sdk.planSwapExactInput({
    includedAmountIn: params.amountIn,
    baseForQuote,
    allowPartialFill,
    slippageBps,
    recipient,
    deadline,
  });

  const quote: LaunchSwapQuote = {
    amountIn: planned.quote.amountIn,
    amountOut: planned.quote.amountOut,
    amountLeft: planned.quote.amountLeft,
    minimumAmountOut: planned.quote.minimumAmountOut,
    baseForQuote,
  };

  if (params.buying) {
    // Curve takes WETH; wrap ETH first (shown as a normal wallet confirm).
    params.onStatus?.("Confirm in wallet…");
    const wrapHash = await params.wallet.sendTransaction({
      account: params.account,
      chain: params.wallet.chain,
      to: WETH_ADDRESS,
      data: encodeFunctionData({ abi: wethAbi, functionName: "deposit" }),
      value: params.amountIn,
    });
    await params.client.waitForTransactionReceipt({ hash: wrapHash });

    const spender = planned.approvalRequirement.spender;
    await ensureAllowance({
      client: params.client,
      wallet: params.wallet,
      account: params.account,
      token: WETH_ADDRESS,
      spender,
      amount: params.amountIn,
      onStatus: () => params.onStatus?.("Confirm in wallet…"),
    });
  } else {
    const spender = planned.approvalRequirement.spender;
    await ensureAllowance({
      client: params.client,
      wallet: params.wallet,
      account: params.account,
      token: planned.approvalRequirement.token,
      spender,
      amount: params.amountIn,
      onStatus: () => params.onStatus?.("Confirm in wallet…"),
    });
  }

  params.onStatus?.("Confirm in wallet…");
  const swapHash = await params.wallet.sendTransaction({
    account: params.account,
    chain: params.wallet.chain,
    to: planned.transaction.to,
    data: planned.transaction.data,
    value: planned.transaction.value ?? 0n,
  });
  await params.client.waitForTransactionReceipt({ hash: swapHash });

  if (!params.buying && quote.amountOut > 0n) {
    params.onStatus?.("Confirm in wallet…");
    const unwrapHash = await params.wallet.writeContract({
      account: params.account,
      chain: params.wallet.chain,
      address: WETH_ADDRESS,
      abi: wethAbi,
      functionName: "withdraw",
      args: [quote.amountOut],
    });
    await params.client.waitForTransactionReceipt({ hash: unwrapHash });
    return { hash: unwrapHash, quote };
  }

  return { hash: swapHash, quote };
}

/** @deprecated Prefer quoteLaunchSwap / executeLaunchSwap for V4 curves. */
export async function createSwapClient(client: PublicClient) {
  const { AmmoraSwapClient, giwaSepoliaAutoRouteDeployment } = await import(
    "@ammora-protocol/sdk"
  );
  const { GIWA_CHAIN_ID } = await import("../chain");
  return AmmoraSwapClient.create(client, {
    deploymentCatalog: {
      [GIWA_CHAIN_ID]: giwaSepoliaAutoRouteDeployment,
    },
  });
}
