"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useSearchParams } from "next/navigation";
import { erc20Abi, formatEther, formatUnits, parseUnits } from "viem";
import {
  useAccount,
  useBalance,
  usePublicClient,
  useReadContract,
  useWalletClient,
} from "wagmi";
import { GlassPanel, PageHeader } from "@/components/ui/GlassPanel";
import {
  fetchLaunches,
  peekLaunchCache,
  type LaunchItem,
} from "@/lib/ammora/launches";
import { executeLaunchSwap, quoteLaunchSwap } from "@/lib/ammora/swap";
import { GIWA_CHAIN_ID } from "@/lib/chain";
import { explorerTx, formatToken, shortAddress } from "@/lib/format";

type Side = "buy" | "sell";

export function SwapForm() {
  const { address, isConnected, chainId } = useAccount();
  const publicClient = usePublicClient();
  const { data: walletClient } = useWalletClient();
  const searchParams = useSearchParams();
  const tokenFromQuery = searchParams.get("token")?.toLowerCase() ?? "";

  const [launches, setLaunches] = useState<LaunchItem[]>(() => peekLaunchCache());
  const [loadingMarkets, setLoadingMarkets] = useState(true);
  const [mineOnly, setMineOnly] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState("");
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
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  const visibleLaunches = useMemo(() => {
    if (!mineOnly || !address) return launches;
    return launches.filter(
      (item) => item.creatorAddress.toLowerCase() === address.toLowerCase(),
    );
  }, [launches, mineOnly, address]);

  const filteredLaunches = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    if (!q) return visibleLaunches;
    return visibleLaunches.filter(
      (item) =>
        item.symbol.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.address.toLowerCase().includes(q),
    );
  }, [visibleLaunches, pickerQuery]);

  const selected = useMemo(
    () => visibleLaunches.find((item) => item.id === selectedId) ?? null,
    [visibleLaunches, selectedId],
  );

  const { data: ethBalance } = useBalance({
    address,
    query: { enabled: !!address, refetchInterval: 12_000 },
  });
  const { data: tokenBalanceRaw } = useReadContract({
    address: selected?.address,
    abi: erc20Abi,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
    query: { enabled: !!address && !!selected, refetchInterval: 12_000 },
  });

  useEffect(() => {
    if (!publicClient) return;
    let cancelled = false;
    (async () => {
      setLoadingMarkets(true);
      try {
        const result = await fetchLaunches({
          client: publicClient,
          fromApp: true,
          includeCreator: address,
        });
        if (cancelled) return;
        setLaunches(result.items);
        if (result.items[0]) {
          const fromQuery = tokenFromQuery
            ? result.items.find(
                (i) => i.address.toLowerCase() === tokenFromQuery,
              )
            : null;
          setSelectedId((prev) => {
            if (fromQuery) return fromQuery.id;
            if (prev && result.items.some((i) => i.id === prev)) return prev;
            return result.items[0].id;
          });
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
  }, [publicClient, tokenFromQuery, address]);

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

  // Auto-estimate when inputs change (debounced to spare public RPC).
  useEffect(() => {
    setError(null);
    setStatus(null);
    if (!publicClient || !selected || !amount.trim()) {
      setQuoteOut("");
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setQuoting(true);
      try {
        const buying = side === "buy";
        const decimals = buying ? 18 : tokenDecimals;
        const amountIn = parseUnits(amount || "0", decimals);
        if (amountIn <= 0n) {
          if (!cancelled) setQuoteOut("");
          return;
        }
        const quote = await quoteLaunchSwap({
          client: publicClient,
          curve: selected.curveAddress,
          buying,
          amountIn,
          slippageBps: 100,
        });
        if (cancelled) return;
        const outDecimals = buying ? tokenDecimals : 18;
        setQuoteOut(formatToken(quote.amountOut, outDecimals, 6));
      } catch (e) {
        if (cancelled) return;
        setQuoteOut("");
        const msg = e instanceof Error ? e.message : "Estimate failed";
        if (!/429|rate limit/i.test(msg)) setError(msg);
      } finally {
        if (!cancelled) setQuoting(false);
      }
    }, 700);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [publicClient, selected, side, amount, tokenDecimals]);

  async function refreshQuote() {
    if (!publicClient || !selected || !amount) return;
    setQuoting(true);
    setError(null);
    setStatus(null);
    try {
      const buying = side === "buy";
      const decimals = buying ? 18 : tokenDecimals;
      const amountIn = parseUnits(amount || "0", decimals);
      if (amountIn <= 0n) throw new Error("Enter an amount greater than 0");

      const quote = await quoteLaunchSwap({
        client: publicClient,
        curve: selected.curveAddress,
        buying,
        amountIn,
        slippageBps: 100,
      });
      const outDecimals = buying ? tokenDecimals : 18;
      setQuoteOut(formatToken(quote.amountOut, outDecimals, 6));
    } catch (e) {
      setQuoteOut("");
      const msg = e instanceof Error ? e.message : "Estimate failed";
      setError(
        /429|rate limit/i.test(msg)
          ? "RPC rate limited — wait a moment and hit Refresh."
          : msg,
      );
    } finally {
      setQuoting(false);
    }
  }

  function flipSide() {
    setSide((s) => (s === "buy" ? "sell" : "buy"));
    setAmount("");
    setQuoteOut("");
    setError(null);
  }

  function setMax() {
    if (side === "buy") {
      if (!ethBalance) return;
      const wei =
        ethBalance.value > parseUnits("0.003", 18)
          ? ethBalance.value - parseUnits("0.003", 18)
          : 0n;
      setAmount(formatEther(wei));
    } else if (tokenBalanceRaw !== undefined) {
      setAmount(formatUnits(tokenBalanceRaw, tokenDecimals));
    }
  }

  function pickToken(item: LaunchItem) {
    setSelectedId(item.id);
    setPickerOpen(false);
    setPickerQuery("");
    setQuoteOut("");
    setError(null);
  }

  async function runSwap() {
    if (!publicClient || !walletClient || !address || !selected) return;
    setBusy(true);
    setError(null);
    setTxHash(null);
    try {
      const buying = side === "buy";
      const decimals = buying ? 18 : tokenDecimals;
      const amountIn = parseUnits(amount || "0", decimals);
      if (amountIn <= 0n) throw new Error("Enter an amount greater than 0");

      // Refresh estimate first so the receive field updates.
      setQuoting(true);
      const quoted = await quoteLaunchSwap({
        client: publicClient,
        curve: selected.curveAddress,
        buying,
        amountIn,
        slippageBps: 100,
      });
      const outDecimals = buying ? tokenDecimals : 18;
      setQuoteOut(formatToken(quoted.amountOut, outDecimals, 6));
      setQuoting(false);

      const result = await executeLaunchSwap({
        client: publicClient,
        wallet: walletClient,
        account: address,
        curve: selected.curveAddress,
        buying,
        amountIn,
        recipient: address,
        slippageBps: 100,
        onStatus: setStatus,
      });
      setTxHash(result.hash);
      setStatus("Swap confirmed");
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Swap failed";
      setError(
        /429|rate limit/i.test(msg)
          ? "RPC rate limited — wait a few seconds and retry."
          : /execution registry|not enabled/i.test(msg)
            ? "This curve isn’t on the native router path. Try again — swaps now use the V4 curve directly."
            : msg,
      );
      setStatus(null);
    } finally {
      setQuoting(false);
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

  const picker =
    mounted &&
    pickerOpen &&
    createPortal(
      <div
        className="token-picker-backdrop"
        role="presentation"
        onClick={() => setPickerOpen(false)}
      >
        <div
          className="token-picker"
          role="dialog"
          aria-modal="true"
          aria-label="Select token"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="token-picker-head">
            <h3>Select a token</h3>
            <button
              type="button"
              className="wallet-modal-close"
              aria-label="Close"
              onClick={() => setPickerOpen(false)}
            >
              ×
            </button>
          </div>
          <div className="side-toggle" style={{ marginBottom: 12 }}>
            <button
              type="button"
              className={`side-btn ${!mineOnly ? "active" : ""}`}
              onClick={() => setMineOnly(false)}
            >
              All launches
            </button>
            <button
              type="button"
              className={`side-btn ${mineOnly ? "active" : ""}`}
              onClick={() => setMineOnly(true)}
              disabled={!address}
            >
              Mine only
            </button>
          </div>
          <input
            className="token-picker-search"
            value={pickerQuery}
            onChange={(e) => setPickerQuery(e.target.value)}
            placeholder="Search name, symbol, or address"
            autoFocus
          />
          <div className="token-picker-list">
            {loadingMarkets && <p className="status">Loading…</p>}
            {!loadingMarkets && filteredLaunches.length === 0 && (
              <p className="status">No matches</p>
            )}
            {filteredLaunches.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`token-picker-item ${item.id === selectedId ? "active" : ""}`}
                onClick={() => pickToken(item)}
              >
                <span className="token-picker-sym">{item.symbol}</span>
                <span className="token-picker-meta">
                  <strong>{item.name}</strong>
                  <span>{shortAddress(item.address)}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>,
      document.body,
    );

  return (
    <div className="stack">
      <PageHeader
        title="Swap"
        subtitle="Buy with ETH or sell for ETH. Estimate updates as you type. First trade may need wrap/approve; MetaMask should batch when it can."
      />

      <div className="swap-shell">
        <GlassPanel className="swap-card">
          <button
            type="button"
            className="swap-token-btn"
            onClick={() => setPickerOpen(true)}
            disabled={loadingMarkets}
          >
            <span className="eyebrow">Token</span>
            <span className="swap-token-btn-main">
              {selected ? (
                <>
                  <strong>{selected.symbol}</strong>
                  <span>{selected.name}</span>
                </>
              ) : (
                <strong>{loadingMarkets ? "Loading…" : "Select token"}</strong>
              )}
            </span>
            <span className="swap-token-btn-chevron">▾</span>
          </button>

          <div className="swap-leg">
            <div className="swap-leg-head">
              <span>You pay</span>
              <button type="button" className="swap-max" onClick={setMax}>
                Balance{" "}
                {Number(payBalance)
                  ? Number(payBalance).toPrecision(6)
                  : payBalance}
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

          <button
            type="button"
            className="swap-flip"
            onClick={flipSide}
            aria-label="Flip"
          >
            ↕
          </button>

          <div className="swap-leg">
            <div className="swap-leg-head">
              <span>You receive</span>
              <span className="faint">{quoting ? "Updating…" : "Est."}</span>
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
            <strong>V4 curve</strong>
            {selected && (
              <>
                <span>Pool</span>
                <strong>{shortAddress(selected.curveAddress)}</strong>
              </>
            )}
          </div>

          <div className="swap-actions">
            <button
              className="btn btn-ghost"
              type="button"
              disabled={!ready || quoting || busy || !selected || !amount}
              onClick={refreshQuote}
            >
              {quoting ? "…" : "Refresh"}
            </button>
            <button
              className="btn btn-primary"
              type="button"
              disabled={!ready || busy || !selected || !amount}
              onClick={runSwap}
            >
              {!ready ? "Connect wallet" : busy ? "Confirm…" : "Swap"}
            </button>
          </div>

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
      {picker}
    </div>
  );
}
