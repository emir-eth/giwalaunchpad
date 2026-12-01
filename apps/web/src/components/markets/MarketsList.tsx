"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePublicClient } from "wagmi";
import { GlassPanel, PageHeader } from "@/components/ui/GlassPanel";
import {
  formatEthCompact,
  readCurveStats,
  type CurveStats,
} from "@/lib/ammora/curve";
import {
  fetchLaunches,
  peekLaunchCache,
  type LaunchItem,
} from "@/lib/ammora/launches";
import { explorerAddress, shortAddress } from "@/lib/format";

type Row = LaunchItem & { stats?: CurveStats | null; statsError?: boolean };

async function mapPool<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  async function worker() {
    while (i < items.length) {
      const idx = i++;
      out[idx] = await fn(items[idx]);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, () => worker()),
  );
  return out;
}

export function MarketsList() {
  const publicClient = usePublicClient();
  const [rows, setRows] = useState<Row[]>(() => peekLaunchCache());
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!publicClient) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const result = await fetchLaunches({ client: publicClient });
        if (cancelled) return;
        setRows(result.items);

        const enriched = await mapPool(result.items, 3, async (item) => {
          try {
            const { erc20Abi } = await import("viem");
            const decimals = Number(
              await publicClient
                .readContract({
                  abi: erc20Abi,
                  address: item.address,
                  functionName: "decimals",
                })
                .catch(() => 18),
            );
            const stats = await readCurveStats({
              client: publicClient,
              curve: item.curveAddress,
              token: item.address,
              decimals,
            });
            return { ...item, stats } satisfies Row;
          } catch {
            return { ...item, stats: null, statsError: true } satisfies Row;
          }
        });
        if (!cancelled) setRows(enriched);
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Failed to load markets");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [publicClient]);

  return (
    <div className="stack">
      <PageHeader
        title="Markets"
        subtitle="Live Ammora launches on GIWA Sepolia. Progress is graduation fill; MC is an ETH estimate from a small curve quote."
      />

      {loading && rows.length === 0 && (
        <GlassPanel className="p-6">
          <p className="status">Loading markets…</p>
        </GlassPanel>
      )}
      {error && (
        <GlassPanel className="p-6">
          <p className="status error">{error}</p>
        </GlassPanel>
      )}
      {!loading && !error && rows.length === 0 && (
        <GlassPanel className="p-6">
          <p className="status">No recent launches on-chain yet.</p>
        </GlassPanel>
      )}

      <div className="market-grid">
        {rows.map((item) => {
          const pct = item.stats?.progressPct ?? 0;
          return (
            <article key={item.id} className="glass market-card">
              <div className="market-card-top">
                <div>
                  <h2 className="market-title">{item.name}</h2>
                  <p className="market-symbol">{item.symbol}</p>
                </div>
                <span className="pill">
                  {item.stats?.statusLabel ?? item.status}
                </span>
              </div>

              <div className="market-stats">
                <div>
                  <span className="eyebrow">MC (est.)</span>
                  <strong>{formatEthCompact(item.stats?.marketCapEth ?? null)}</strong>
                </div>
                <div>
                  <span className="eyebrow">Price</span>
                  <strong>{formatEthCompact(item.stats?.priceEth ?? null)}</strong>
                </div>
                <div>
                  <span className="eyebrow">Raised</span>
                  <strong>
                    {item.stats
                      ? `${Number(item.stats.quoteReserveEth).toLocaleString(undefined, { maximumFractionDigits: 4 })} / ${Number(item.stats.targetEth).toLocaleString(undefined, { maximumFractionDigits: 2 })} ETH`
                      : "—"}
                  </strong>
                </div>
              </div>

              <div className="market-progress">
                <div className="market-progress-head">
                  <span>Graduation</span>
                  <strong>{pct.toFixed(1)}%</strong>
                </div>
                <div className="market-progress-track">
                  <div
                    className="market-progress-fill"
                    style={{ width: `${Math.min(100, pct)}%` }}
                  />
                </div>
              </div>

              <div className="market-card-foot">
                <a
                  href={explorerAddress(item.address)}
                  target="_blank"
                  rel="noreferrer"
                  className="quiet-link"
                >
                  {shortAddress(item.address)}
                </a>
                <Link
                  href={`/swap`}
                  className="btn btn-primary"
                  style={{ padding: "10px 14px" }}
                >
                  Trade
                </Link>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
