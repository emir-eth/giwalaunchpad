import type { Address, Hash, Hex, PublicClient, WalletClient } from "viem";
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

type TxCall = { to: Address; data: Hex; value?: bigint };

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

async function readAllowance(
  client: PublicClient,
  token: Address,
  owner: Address,
  spender: Address,
) {
  return client.readContract({
    address: token,
    abi: erc20Abi,
    functionName: "allowance",
    args: [owner, spender],
  });
}

async function sendCallsBatched(
  wallet: WalletClient,
  account: Address,
  calls: TxCall[],
): Promise<Hash | null> {
  if (calls.length === 0) return null;
  if (typeof wallet.sendCalls !== "function") return null;
  try {
    const { id } = await wallet.sendCalls({
      account,
      forceAtomic: true,
      calls: calls.map((c) => ({
        to: c.to,
        data: c.data,
        value: c.value ?? 0n,
      })),
    });
    if (typeof wallet.waitForCallsStatus === "function") {
      const status = await wallet.waitForCallsStatus({ id });
      const receipt = status.receipts?.[status.receipts.length - 1];
      if (receipt?.transactionHash) return receipt.transactionHash;
    }
    // Batch accepted; no single hash — use id as stand-in for UI link skip.
    return id as Hash;
  } catch {
    return null;
  }
}

async function sendSequential(
  client: PublicClient,
  wallet: WalletClient,
  account: Address,
  calls: TxCall[],
  onStatus?: (s: string) => void,
): Promise<Hash> {
  let last: Hash = "0x" as Hash;
  for (const call of calls) {
    onStatus?.("Confirm in wallet…");
    last = await wallet.sendTransaction({
      account,
      chain: wallet.chain,
      to: call.to,
      data: call.data,
      value: call.value ?? 0n,
    });
    await client.waitForTransactionReceipt({ hash: last });
  }
  return last;
}

/**
 * Buy with ETH or sell for ETH on a V4 launch curve.
 * Prefers one MetaMask batch (wrap/approve/swap together); falls back to fewer sequential txs.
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
  const { classifyAmmoraV4ExactInputFill } = await import("@ammora-protocol/sdk");
  const sdk = await curveClient(params.client, params.curve);
  const recipient = params.recipient ?? params.account;
  const slippageBps = params.slippageBps ?? 100;
  const deadline = BigInt(Math.floor(Date.now() / 1000) + 600);
  const baseForQuote = !params.buying;

  const rawQuote = await sdk.quoteExactInput(params.amountIn, baseForQuote);
  const fill = classifyAmmoraV4ExactInputFill(rawQuote, baseForQuote);

  const planned = await sdk.planSwapExactInput({
    includedAmountIn: params.amountIn,
    baseForQuote,
    allowPartialFill: fill.allowPartialFill,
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

  const spender = planned.approvalRequirement.spender;
  const calls: TxCall[] = [];

  if (params.buying) {
    const wethBal = await params.client.readContract({
      address: WETH_ADDRESS,
      abi: erc20Abi,
      functionName: "balanceOf",
      args: [params.account],
    });
    const needWrap =
      wethBal >= params.amountIn ? 0n : params.amountIn - wethBal;
    if (needWrap > 0n) {
      calls.push({
        to: WETH_ADDRESS,
        data: encodeFunctionData({ abi: wethAbi, functionName: "deposit" }),
        value: needWrap,
      });
    }

    const allowance = await readAllowance(
      params.client,
      WETH_ADDRESS,
      params.account,
      spender,
    );
    if (allowance < params.amountIn) {
      calls.push({
        to: WETH_ADDRESS,
        data: encodeFunctionData({
          abi: erc20Abi,
          functionName: "approve",
          args: [spender, maxUint256],
        }),
      });
    }
  } else {
    const token = planned.approvalRequirement.token;
    const allowance = await readAllowance(
      params.client,
      token,
      params.account,
      spender,
    );
    if (allowance < params.amountIn) {
      calls.push({
        to: token,
        data: encodeFunctionData({
          abi: erc20Abi,
          functionName: "approve",
          args: [spender, maxUint256],
        }),
      });
    }
  }

  calls.push({
    to: planned.transaction.to,
    data: planned.transaction.data,
    value: planned.transaction.value ?? 0n,
  });

  // Sell: unwrap WETH → ETH in the same batch when possible.
  if (!params.buying && quote.amountOut > 0n) {
    calls.push({
      to: WETH_ADDRESS,
      data: encodeFunctionData({
        abi: wethAbi,
        functionName: "withdraw",
        args: [quote.amountOut],
      }),
    });
  }

  params.onStatus?.("Confirm in wallet…");
  const batched = await sendCallsBatched(params.wallet, params.account, calls);
  if (batched) {
    params.onStatus?.("Swap confirmed");
    return { hash: batched, quote };
  }

  // Fallback: one MetaMask popup per step (only the steps we still need).
  const hash = await sendSequential(
    params.client,
    params.wallet,
    params.account,
    calls,
    params.onStatus,
  );
  params.onStatus?.("Swap confirmed");
  return { hash, quote };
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
