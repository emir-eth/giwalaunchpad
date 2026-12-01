"use client";

import { useEffect, useMemo, useState } from "react";
import type { Address } from "viem";
import { erc20Abi, formatEther, formatUnits, parseUnits } from "viem";
import {
  useAccount,
  useBalance,
  usePublicClient,
  useReadContract,
  useWalletClient,
} from "wagmi";
import type { AmmoraSwapModel } from "@ammora-protocol/sdk";
import { GlassPanel, PageHeader } from "@/components/ui/GlassPanel";
import { WETH_ADDRESS } from "@/lib/ammora/fees";
import {
  fetchLaunches,
  peekLaunchCache,
  type LaunchItem,
} from "@/lib/ammora/launches";
import { createSwapClient } from "@/lib/ammora/swap";
import { GIWA_CHAIN_ID } from "@/lib/chain";
import { explorerTx, formatToken, shortAddress } from "@/lib/format";

type Side = "buy" | "sell";

const SWAP_MODEL: AmmoraSwapModel = "dbc";

export function SwapForm() {
  const { address, isConnected, chainId } = useAccount();
  const publicClient = usePublicClient();
  const { data: walletClient } = useWalletClient();

  const [launches, setLaunches] = useState<LaunchItem[]>(() => peekLaunchCache());
  const [loadingMarkets, setLoadingMarkets] = useState(true);
  const [mineOnly, setMineOnly] = useState(false);
  const [selectedId, setSelectedId] = useState("");
  const [side, setSide] = useState<Side>("buy");
  const [amount, setAmount] = useState("0.01");
  const [tokenDecimals, setTokenDecimals] = useState(18);
  const [quoteOut, setQuoteOut] = useState<string>("");
  const [quoting, setQuoting] = useState(false);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const visibleLaunches = useMemo(() => {
    if (!mineOnly || !address) return launches;
    return launches.filter(
      (item) => item.creatorAddress.toLowerCase() === address.toLowerCase(),
    );
  }, [launches, mineOnly, address]);

  const selected = useMemo(
    () => visibleLaunches.find((item) => item.id === selectedId) ?? null,
    [visibleLaunches, selectedId],
  );

  const { data: ethBalance } = useBalance({
    address,
    query: { enabled: !!address },
  });
  const { data: tokenBalanceRaw } = useReadContract({
    address: selected?.address,
    abi: erc20Abi,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
    query: { enabled: !!address && !!selected },
  });

  useEffect(() => {
    if (!publicClient) return;
    let cancelled = false;
    (async () => {
      setLoadingMarkets(true);
      try {
        const result = await fetchLaunches({ client: publicClient });
        if (cancelled) return;
        setLaunches(result.items);
        if (result.items[0]) {
          setSelectedId((prev) =>
            prev && result.items.some((i) => i.id === prev)
              ? prev
              : result.items[0].id,
          );
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Couldn’t load markets");
        }
      } finally {
        if (!cancelled) setLoadingMarkets(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [publicClient]);

  useEffect(() => {
    if (visibleLaunches.length === 0) {
      setSelectedId("");
      return;
    }
    if (!visibleLaunches.some((item) => item.id === selectedId)) {
      setSelectedId(visibleLaunches[0].id);
    }
  }, [visibleLaunches, selectedId]);

  useEffect(() => {
    if (!publicClient || !selected) {
      setTokenDecimals(18);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const decimals = await publicClient.readContract({
          abi: erc20Abi,
          address: selected.address,
          functionName: "decimals",
        });
        if (!cancelled) setTokenDecimals(Number(decimals));
      } catch {
        if (!cancelled) setTokenDecimals(18);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [publicClient, selected]);

  // Live quote while typing
  useEffect(() => {
    if (!publicClient || !address || !selected || !amount) {
      setQuoteOut("");
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setQuoting(true);
      setError(null);
      try {
        const swaps = await createSwapClient(publicClient);
        const buying = side === "buy";
        const tokenIn = (buying ? WETH_ADDRESS : selected.address) as Address;
        const decimals = buying ? 18 : tokenDecimals;
        const amountIn = parseUnits(amount || "0", decimals);
        if (amountIn <= 0n) {
          if (!cancelled) setQuoteOut("");
          return;
        }
        const prepared = await swaps.prepareExactIn({
          model: SWAP_MODEL,
          pool: selected.curveAddress,
          tokenIn,
          inputAsset: buying ? "native" : "erc20",
          outputAsset: buying ? "erc20" : "native",
          amountIn,
          payer: address,
          recipient: address,
          slippageBps: 100,
          executionMode: "direct-wallet",
        });
        const outDecimals = buying ? tokenDecimals : 18;
        if (!cancelled) {
          setQuoteOut(
            formatToken(prepared.quote.expectedAmountOut, outDecimals, 6),
          );
        }
      } catch (e) {
        if (!cancelled) {
          setQuoteOut("");
          setError(e instanceof Error ? e.message : "Quote failed");
        }
      } finally {
        if (!cancelled) setQuoting(false);
      }
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [publicClient, address, selected, amount, side, tokenDecimals]);

  function flipSide() {
    setSide((s) => (s === "buy" ? "sell" : "buy"));
    setAmount("");
    setQuoteOut("");
    setError(null);
  }

  function setMax() {
    if (side === "buy") {
      if (!ethBalance) return;
      // leave a little for gas
      const wei = ethBalance.value > parseUnits("0.002", 18)
        ? ethBalance.value - parseUnits("0.002", 18)
        : 0n;
      setAmount(formatEther(wei));
    } else if (tokenBalanceRaw !== undefined) {
      setAmount(formatUnits(tokenBalanceRaw, tokenDecimals));
    }
  }

  async function runSwap() {
    if (!publicClient || !walletClient || !address || !selected) return;
    setBusy(true);
    setError(null);
    setTxHash(null);
    setStatus("Confirm in MetaMask…");
    try {
      const swaps = await createSwapClient(publicClient);
      const buying = side === "buy";
      const tokenIn = (buying ? WETH_ADDRESS : selected.address) as Address;
      const decimals = buying ? 18 : tokenDecimals;
      const amountIn = parseUnits(amount || "0", decimals);
      if (amountIn <= 0n) throw new Error("Enter an amount greater than 0");

      const prepared = await swaps.prepareExactIn({
        model: SWAP_MODEL,
        pool: selected.curveAddress,
        tokenIn,
        inputAsset: buying ? "native" : "erc20",
        outputAsset: buying ? "erc20" : "native",
        amountIn,
        payer: address,
        recipient: address,
        slippageBps: 100,
        executionMode: "direct-wallet",
      });

      const result = await prepared.execute(walletClient, {
        onStatus: (s) => setStatus(s.type),
      });
      setTxHash(result.hash);
      setStatus("Swap confirmed");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Swap failed");
      setStatus(null);
    } finally {
      setBusy(false);
    }
  }

  const ready =
    isConnected && chainId === GIWA_CHAIN_ID && !!walletClient && !!publicClient;

  const paySymbol = side === "buy" ? "ETH" : selected?.symbol || "TOKEN";
  const receiveSymbol = side === "buy" ? selected?.symbol || "TOKEN" : "ETH";
  const payBalance =
    side === "buy"
      ? ethBalance
        ? formatEther(ethBalance.value)
        : "—"
      : tokenBalanceRaw !== undefined
        ? formatUnits(tokenBalanceRaw, tokenDecimals)
        : "—";

  return (
    <div className="stack">
      <PageHeader
        title="Swap"
        subtitle="Uniswap-style exact-in trade on Ammora bonding curves. ETH in, token out — or the reverse."
      />

      <div className="swap-shell">
        <GlassPanel className="swap-card">
          <div className="swap-card-top">
            <div className="side-toggle swap-filter">
              <button
                type="button"
                className={`side-btn ${!mineOnly ? "active" : ""}`}
                onClick={() => setMineOnly(false)}
              >
                All
              </button>
              <button
                type="button"
                className={`side-btn ${mineOnly ? "active" : ""}`}
                onClick={() => setMineOnly(true)}
                disabled={!address}
              >
                Mine
              </button>
            </div>
            <select
              className="swap-token-select"
              value={selectedId}
              disabled={loadingMarkets || visibleLaunches.length === 0}
              onChange={(e) => {
                setSelectedId(e.target.value);
                setQuoteOut("");
                setTxHash(null);
                setError(null);
              }}
            >
              {loadingMarkets && <option value="">Loading markets…</option>}
              {!loadingMarkets && visibleLaunches.length === 0 && (
                <option value="">No tokens yet</option>
              )}
              {visibleLaunches.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.symbol} — {item.name}
                </option>
              ))}
            </select>
          </div>

          <div className="swap-leg">
            <div className="swap-leg-head">
              <span>You pay</span>
              <button type="button" className="swap-max" onClick={setMax}>
                Balance {Number(payBalance) ? Number(payBalance).toPrecision(6) : payBalance}
              </button>
            </div>
            <div className="swap-leg-row">
              <input
                className="swap-amount"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                inputMode="decimal"
                placeholder="0"
              />
              <div className="swap-asset-chip">{paySymbol}</div>
            </div>
          </div>

          <button type="button" className="swap-flip" onClick={flipSide} aria-label="Flip">
            ↕
          </button>

          <div className="swap-leg">
            <div className="swap-leg-head">
              <span>You receive</span>
              <span className="faint">{quoting ? "Quoting…" : "Est."}</span>
            </div>
            <div className="swap-leg-row">
              <input
                className="swap-amount"
                value={quoteOut}
                readOnly
                placeholder="0"
              />
              <div className="swap-asset-chip">{receiveSymbol}</div>
            </div>
          </div>

          <div className="swap-meta">
            <span>Slippage</span>
            <strong>1%</strong>
            <span>Route</span>
            <strong>Ammora curve</strong>
            {selected && (
              <>
                <span>Pool</span>
                <strong>{shortAddress(selected.curveAddress)}</strong>
              </>
            )}
          </div>

          <button
            className="btn btn-primary swap-submit"
            type="button"
            disabled={!ready || busy || !selected || !amount}
            onClick={runSwap}
          >
            {!ready
              ? "Connect wallet"
              : busy
                ? "Confirm in wallet…"
                : side === "buy"
                  ? `Buy ${selected?.symbol || "token"}`
                  : `Sell ${selected?.symbol || "token"}`}
          </button>

          {status && <p className="status">{status}</p>}
          {txHash && (
            <p className="status ok">
              <a href={explorerTx(txHash)} target="_blank" rel="noreferrer">
                View tx {shortAddress(txHash)}
              </a>
            </p>
          )}
          {error && <p className="status error">{error}</p>}
        </GlassPanel>
      </div>
    </div>
  );
}
