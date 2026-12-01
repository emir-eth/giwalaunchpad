"use client";

import { useEffect, useMemo, useState } from "react";
import type { Address } from "viem";
import { erc20Abi, parseUnits } from "viem";
import { useAccount, usePublicClient, useWalletClient } from "wagmi";
import type { AmmoraLaunchSummary, AmmoraSwapModel } from "@ammora-protocol/sdk";
import { GlassPanel, PageHeader } from "@/components/ui/GlassPanel";
import { createDataClient } from "@/lib/ammora/data";
import { WETH_ADDRESS } from "@/lib/ammora/fees";
import { createSwapClient } from "@/lib/ammora/swap";
import { GIWA_CHAIN_ID } from "@/lib/chain";
import { explorerTx, formatToken, shortAddress } from "@/lib/format";

type Side = "buy" | "sell";

function swapModelFor(launch: AmmoraLaunchSummary): AmmoraSwapModel {
  if (launch.status === "MIGRATED") return "concentrated";
  return "dbc";
}

export function SwapForm() {
  const { address, isConnected, chainId } = useAccount();
  const publicClient = usePublicClient();
  const { data: walletClient } = useWalletClient();

  const [launches, setLaunches] = useState<AmmoraLaunchSummary[]>([]);
  const [loadingMarkets, setLoadingMarkets] = useState(true);
  const [selectedId, setSelectedId] = useState("");
  const [side, setSide] = useState<Side>("buy");
  const [amount, setAmount] = useState("0.01");
  const [tokenDecimals, setTokenDecimals] = useState(18);
  const [quoteOut, setQuoteOut] = useState<string | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const selected = useMemo(
    () => launches.find((item) => item.id === selectedId) ?? null,
    [launches, selectedId],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoadingMarkets(true);
      try {
        const data = await createDataClient();
        const page = await data.getLaunches({ chainId: BigInt(GIWA_CHAIN_ID) });
        if (cancelled) return;
        setLaunches(page.items);
        if (page.items[0]) setSelectedId(page.items[0].id);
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
  }, []);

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

  async function runSwap() {
    if (!publicClient || !walletClient || !address || !selected) return;
    setBusy(true);
    setError(null);
    setQuoteOut(null);
    setTxHash(null);
    setStatus("Getting quote…");
    try {
      const swaps = await createSwapClient(publicClient);
      const buying = side === "buy";
      const tokenIn = (buying ? WETH_ADDRESS : selected.address) as Address;
      const decimals = buying ? 18 : tokenDecimals;
      const amountIn = parseUnits(amount || "0", decimals);
      if (amountIn <= 0n) throw new Error("Enter an amount greater than 0");

      // Curve still prices vs WETH; native router wraps/unwraps ETH for you.
      const prepared = await swaps.prepareExactIn({
        model: swapModelFor(selected),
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
      setQuoteOut(
        buying
          ? `~${formatToken(prepared.quote.expectedAmountOut, outDecimals)} token`
          : `~${formatToken(prepared.quote.expectedAmountOut, outDecimals)} ETH`,
      );
      setStatus("Confirm in MetaMask…");

      const result = await prepared.execute(walletClient, {
        onStatus: (s) => setStatus(s.type),
      });
      setTxHash(result.hash);
      setStatus("Done");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Swap failed");
      setStatus(null);
    } finally {
      setBusy(false);
    }
  }

  const ready =
    isConnected && chainId === GIWA_CHAIN_ID && !!walletClient && !!publicClient;

  const tokenLabel = selected ? shortAddress(selected.address) : "token";

  return (
    <div className="stack">
      <GlassPanel className="p-6">
        <PageHeader
          title="Swap"
          subtitle="Buy or sell a launched token with ETH on its Ammora curve."
        />

        <div className="swap-explain">
          <p>
            <strong>Buy</strong> = spend ETH, get the token.
          </p>
          <p>
            <strong>Sell</strong> = give the token back, get ETH.
          </p>
          <p className="muted text-sm mb-0">
            Behind the scenes Ammora uses WETH; the router wraps/unwraps so you
            only deal with ETH.
          </p>
        </div>

        <div className="stack" style={{ maxWidth: 520 }}>
          <div className="field">
            <label htmlFor="launch">Which token?</label>
            <select
              id="launch"
              value={selectedId}
              disabled={loadingMarkets || launches.length === 0}
              onChange={(e) => {
                setSelectedId(e.target.value);
                setQuoteOut(null);
                setTxHash(null);
                setError(null);
              }}
            >
              {loadingMarkets && <option value="">Loading…</option>}
              {!loadingMarkets && launches.length === 0 && (
                <option value="">Nothing listed yet — launch one first</option>
              )}
              {launches.map((item) => (
                <option key={item.id} value={item.id}>
                  {shortAddress(item.address)} · {item.status}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <span className="field-label">What do you want to do?</span>
            <div className="side-toggle">
              <button
                type="button"
                className={`side-btn ${side === "buy" ? "active" : ""}`}
                onClick={() => setSide("buy")}
              >
                Buy with ETH
              </button>
              <button
                type="button"
                className={`side-btn ${side === "sell" ? "active" : ""}`}
                onClick={() => setSide("sell")}
              >
                Sell for ETH
              </button>
            </div>
          </div>

          <div className="field">
            <label htmlFor="amount">
              {side === "buy" ? "ETH to spend" : `Amount of ${tokenLabel}`}
            </label>
            <input
              id="amount"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              inputMode="decimal"
              placeholder="0.01"
            />
          </div>

          <button
            className="btn btn-primary"
            type="button"
            disabled={!ready || busy || !selected || !amount}
            onClick={runSwap}
          >
            {busy ? "Working…" : side === "buy" ? "Buy token" : "Sell token"}
          </button>

          {!ready && (
            <p className="status">Connect MetaMask on GIWA Sepolia first.</p>
          )}
          {quoteOut && <p className="status ok">You get {quoteOut}</p>}
          {status && <p className="status">{status}</p>}
          {txHash && (
            <p className="status ok">
              <a href={explorerTx(txHash)} target="_blank" rel="noreferrer">
                View tx {shortAddress(txHash)}
              </a>
            </p>
          )}
          {error && <p className="status error">{error}</p>}
        </div>
      </GlassPanel>
    </div>
  );
}
