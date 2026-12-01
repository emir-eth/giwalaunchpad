"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { formatEther, formatUnits } from "viem";
import { useAccount } from "wagmi";
import { GlassPanel, PageHeader } from "@/components/ui/GlassPanel";
import type { WalletStats } from "@/lib/walletActivity";
import { explorerAddress, explorerTx, shortAddress } from "@/lib/format";

function formatWhen(ts: number | null) {
  if (!ts) return "—";
  return new Date(ts).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function formatEthWei(wei: string) {
  try {
    const n = Number(formatEther(BigInt(wei)));
    if (!Number.isFinite(n)) return wei;
    if (n === 0) return "0";
    if (n < 0.0001) return n.toExponential(2);
    return n.toLocaleString(undefined, { maximumFractionDigits: 6 });
  } catch {
    return "—";
  }
}

function dirClass(dir: string) {
  if (dir === "in") return "wallet-dir in";
  if (dir === "out") return "wallet-dir out";
  return "wallet-dir";
}

export function WalletLookup() {
  const { address: connected } = useAccount();
  const [input, setInput] = useState("");
  const [stats, setStats] = useState<WalletStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const lookup = useCallback(async (raw: string) => {
    const q = raw.trim();
    if (!q) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/wallet/${encodeURIComponent(q)}`);
      const data = (await res.json()) as WalletStats & { error?: string };
      if (!res.ok) throw new Error(data.error || "Lookup failed");
      setStats(data);
      setInput(data.address);
    } catch (e) {
      setStats(null);
      setError(e instanceof Error ? e.message : "Lookup failed");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (connected && !input) setInput(connected);
  }, [connected, input]);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void lookup(input);
  }

  return (
    <div className="stack">
      <PageHeader
        title="Wallet"
        subtitle="Paste any GIWA Sepolia address to see balance, tokens, and recent activity."
      />

      <GlassPanel className="wallet-lookup-card">
        <form className="wallet-lookup-form" onSubmit={onSubmit}>
          <label htmlFor="wallet-addr" className="eyebrow">
            Address
          </label>
          <div className="wallet-lookup-row">
            <input
              id="wallet-addr"
              className="token-picker-search"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="0x…"
              spellCheck={false}
              autoComplete="off"
            />
            <button className="btn btn-primary" type="submit" disabled={loading || !input.trim()}>
              {loading ? "Looking…" : "Look up"}
            </button>
          </div>
          {connected && (
            <button
              type="button"
              className="quiet-link"
              style={{ alignSelf: "flex-start" }}
              onClick={() => void lookup(connected)}
            >
              Use connected wallet ({shortAddress(connected)})
            </button>
          )}
        </form>
        {error && <p className="status error">{error}</p>}
      </GlassPanel>

      {stats && (
        <>
          <GlassPanel className="wallet-hero">
            <div className="wallet-hero-top">
              <div>
                <p className="eyebrow">Wallet</p>
                <h2 className="wallet-hero-addr">{shortAddress(stats.address)}</h2>
                <a
                  className="quiet-link"
                  href={explorerAddress(stats.address)}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open in explorer
                </a>
              </div>
              <div className="wallet-hero-bal">
                <span className="eyebrow">ETH balance</span>
                <strong>{formatEthWei(stats.ethBalanceWei)} ETH</strong>
              </div>
            </div>

            <div className="wallet-stat-grid">
              <div>
                <span className="eyebrow">Recent txs</span>
                <strong>{stats.txCount}</strong>
              </div>
              <div>
                <span className="eyebrow">Success / fail</span>
                <strong>
                  {stats.successCount} / {stats.failCount}
                </strong>
              </div>
              <div>
                <span className="eyebrow">Counterparties</span>
                <strong>{stats.uniqueCounterparties}</strong>
              </div>
              <div>
                <span className="eyebrow">Launchpad</span>
                <strong>{stats.launchpadTouches}</strong>
              </div>
              <div>
                <span className="eyebrow">GM / GN</span>
                <strong>{stats.engagementTouches}</strong>
              </div>
              <div>
                <span className="eyebrow">First seen</span>
                <strong className="wallet-stat-sm">{formatWhen(stats.firstSeen)}</strong>
              </div>
            </div>
          </GlassPanel>

          <div className="wallet-split">
            <GlassPanel className="wallet-panel">
              <h3 className="wallet-panel-title">Tokens</h3>
              {stats.tokens.length === 0 ? (
                <p className="status">No ERC-20 balances found.</p>
              ) : (
                <ul className="wallet-token-list">
                  {stats.tokens.map((t) => {
                    let bal = t.balanceRaw;
                    try {
                      bal = Number(
                        formatUnits(BigInt(t.balanceRaw), t.decimals),
                      ).toLocaleString(undefined, { maximumFractionDigits: 4 });
                    } catch {
                      // keep raw
                    }
                    return (
                      <li key={t.address}>
                        <div>
                          <strong>{t.symbol}</strong>
                          <span>{t.name}</span>
                        </div>
                        <div className="wallet-token-right">
                          <strong>{bal}</strong>
                          <a
                            href={explorerAddress(t.address)}
                            target="_blank"
                            rel="noreferrer"
                            className="quiet-link"
                          >
                            {shortAddress(t.address)}
                          </a>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </GlassPanel>

            <GlassPanel className="wallet-panel">
              <h3 className="wallet-panel-title">Activity</h3>
              {stats.activity.length === 0 ? (
                <p className="status">No recent activity.</p>
              ) : (
                <ul className="wallet-activity-list">
                  {stats.activity.map((item, i) => (
                    <li key={`${item.hash}-${i}`}>
                      <div className="wallet-activity-main">
                        <span className={dirClass(item.direction)}>
                          {item.direction}
                        </span>
                        <div>
                          <strong>{item.label}</strong>
                          <span className="wallet-activity-meta">
                            {formatWhen(item.timestamp)}
                            {!item.success ? " · failed" : ""}
                          </span>
                        </div>
                      </div>
                      <div className="wallet-activity-side">
                        <strong>
                          {item.isToken
                            ? `${item.tokenValue ?? "—"} ${item.tokenSymbol || ""}`
                            : item.valueWei !== "0"
                              ? `${formatEthWei(item.valueWei)} ETH`
                              : "—"}
                        </strong>
                        <a
                          href={explorerTx(item.hash)}
                          target="_blank"
                          rel="noreferrer"
                          className="quiet-link"
                        >
                          {shortAddress(item.hash)}
                        </a>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </GlassPanel>
          </div>
        </>
      )}
    </div>
  );
}
