"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useAccount, usePublicClient } from "wagmi";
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
type SortKey = "hot" | "mc" | "new";

async function mapPool<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  async function worker() {
    while (i < items.length) {
      const idx = i++;
      out[idx] = await fn(items[idx], idx);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, () => worker()),
  );
  return out;
}

function sortRows(rows: Row[], sort: SortKey): Row[] {
  if (sort === "new") return rows;
  const copy = [...rows];
  copy.sort((a, b) => {
    if (sort === "mc") {
      const am = a.stats?.marketCapEth ?? -1;
      const bm = b.stats?.marketCapEth ?? -1;
      if (bm !== am) return bm - am;
    }
    const ar = a.stats?.raisedEth ?? -1;
    const br = b.stats?.raisedEth ?? -1;
    if (br !== ar) return br - ar;
    const ap = a.stats?.progressPct ?? -1;
    const bp = b.stats?.progressPct ?? -1;
    if (bp !== ap) return bp - ap;
    return 0;
  });
  return copy;
}

export function MarketsList() {
  const { address } = useAccount();
  const publicClient = usePublicClient();
  const [rows, setRows] = useState<Row[]>(() => peekLaunchCache());
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [enriching, setEnriching] = useState(false);
  const [sort, setSort] = useState<SortKey>("hot");

  useEffect(() => {
    if (!publicClient) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const result = await fetchLaunches({
          client: publicClient,
          fromApp: true,
          // Pre-tag launches (empty metadata) still show for the creator.
          includeCreator: address,
        });
        if (cancelled) return;
        setRows(result.items);
        setLoading(false);
        if (result.items.length === 0) return;

        setEnriching(true);
        await mapPool(result.items, 2, async (item, index) => {
          if (cancelled) return item as Row;
          if (index > 0) await new Promise((r) => setTimeout(r, 180));
          try {
            const stats = await readCurveStats({
              client: publicClient,
              curve: item.curveAddress,
              token: item.address,
              decimals: 18,
            });
            const next = { ...item, stats } satisfies Row;
            if (!cancelled) {
              setRows((prev) =>
                prev.map((row) => (row.id === item.id ? next : row)),
              );
            }
            return next;
          } catch {
            const next = {
              ...item,
              stats: null,
              statsError: true,
            } satisfies Row;
            if (!cancelled) {
              setRows((prev) =>
                prev.map((row) => (row.id === item.id ? next : row)),
              );
            }
            return next;
          }
        });
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Failed to load markets");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
          setEnriching(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [publicClient, address]);

  const sorted = useMemo(() => sortRows(rows, sort), [rows, sort]);

  return (
    <div className="stack">
      <PageHeader
        title="Markets"
        subtitle="Giwa Launchpad tokens (tagged + your wallet’s launches). Ranked by raised ETH or market cap."
      />

      <div className="side-toggle market-sort">
        <button
          type="button"
          className={`side-btn ${sort === "hot" ? "active" : ""}`}
          onClick={() => setSort("hot")}
        >
          Hot
        </button>
        <button
          type="button"
          className={`side-btn ${sort === "mc" ? "active" : ""}`}
          onClick={() => setSort("mc")}
        >
          Market cap
        </button>
        <button
          type="button"
          className={`side-btn ${sort === "new" ? "active" : ""}`}
          onClick={() => setSort("new")}
        >
          Newest
        </button>
      </div>

      {loading && rows.length === 0 && (
        <GlassPanel className="p-6">
          <p className="status">Loading markets…</p>
        </GlassPanel>
      )}
      {enriching && <p className="status">Updating MC &amp; progress…</p>}
      {error && (
        <GlassPanel className="p-6">
          <p className="status error">{error}</p>
        </GlassPanel>
      )}
      {!loading && !error && rows.length === 0 && (
        <GlassPanel className="p-6">
          <p className="status">
            No launches yet. Connect the wallet that launched, or{" "}
            <Link href="/launch" className="quiet-link">
              launch a new token
            </Link>
            .
          </p>
        </GlassPanel>
      )}

      <div className="market-grid">
        {sorted.map((item, rank) => {
          const pct = item.stats?.progressPct ?? 0;
          return (
            <article key={item.id} className="glass market-card">
              <div className="market-card-top">
                <div>
                  <p className="market-rank">#{rank + 1}</p>
                  <h2 className="market-title">{item.name}</h2>
                  <p className="market-symbol">{item.symbol}</p>
                </div>
                <span className="pill">
                  {item.stats?.statusLabel ?? item.status}
                </span>
              </div>

              <div className="market-stats">
                <div>
                  <span className="eyebrow">MC (circ.)</span>
                  <strong>
                    {formatEthCompact(item.stats?.marketCapEth ?? null)}
                  </strong>
                </div>
                <div>
                  <span className="eyebrow">Price</span>
                  <strong>
                    {item.stats?.priceEth && item.stats.priceEth > 0
                      ? `${(1 / item.stats.priceEth).toLocaleString(undefined, { maximumFractionDigits: 2 })} ${item.symbol} / ETH`
                      : "—"}
                  </strong>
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
                  href={`/swap?token=${item.address}`}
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
