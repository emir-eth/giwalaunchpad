"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useAccount, usePublicClient } from "wagmi";
import { GlassPanel, PageHeader } from "@/components/ui/GlassPanel";
import {
  formatTokenPrice,
  readCurveStats,
  type CurveStats,
} from "@/lib/ammora/curve";
import { erc20Abi } from "viem";
import {
  fetchLaunches,
  peekLaunchCache,
  type LaunchItem,
} from "@/lib/ammora/launches";
import { explorerAddress, shortAddress } from "@/lib/format";

type Row = LaunchItem & { stats?: CurveStats | null; statsError?: boolean };
type SortKey = "price" | "new";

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
    const ap = a.stats?.priceEth ?? -1;
    const bp = b.stats?.priceEth ?? -1;
    return bp - ap;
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
  const [sort, setSort] = useState<SortKey>("price");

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
        subtitle="Giwa Launchpad tokens — spot price in ETH per token."
      />

      <div className="side-toggle market-sort">
        <button
          type="button"
          className={`side-btn ${sort === "price" ? "active" : ""}`}
          onClick={() => setSort("price")}
        >
          Price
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
      {enriching && <p className="status">Updating prices…</p>}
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
        {sorted.map((item, rank) => (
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

            <div className="market-price">
              <span className="eyebrow">Price</span>
              <strong>
                {formatTokenPrice(item.stats?.priceEth ?? null, item.symbol)}
              </strong>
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
                Swap
              </Link>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
