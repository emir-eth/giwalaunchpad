"use client";

import { useEffect, useState } from "react";
import { usePublicClient } from "wagmi";
import { GlassPanel, PageHeader } from "@/components/ui/GlassPanel";
import {
  fetchLaunches,
  peekLaunchCache,
  type LaunchItem,
} from "@/lib/ammora/launches";
import { explorerAddress, shortAddress } from "@/lib/format";

export function MarketsList() {
  const publicClient = usePublicClient();
  const [items, setItems] = useState<LaunchItem[]>(() => peekLaunchCache());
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
        setItems(result.items);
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
      <GlassPanel className="p-6">
        <PageHeader
          title="Markets"
          subtitle="Every recent token launch on Ammora’s GIWA factory — yours and everyone else’s. Open one in Swap to trade it."
        />
        {loading && items.length === 0 && (
          <p className="status">Loading launches…</p>
        )}
        {error && <p className="status error">{error}</p>}
        {!loading && !error && items.length === 0 && (
          <p className="status">No recent launches on-chain yet.</p>
        )}
        {items.length > 0 && (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Symbol</th>
                  <th>Token</th>
                  <th>Curve</th>
                  <th>Config</th>
                  <th>Creator</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td>{item.name}</td>
                    <td>
                      <span className="pill">{item.symbol}</span>
                    </td>
                    <td>
                      <a
                        href={explorerAddress(item.address)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {shortAddress(item.address)}
                      </a>
                    </td>
                    <td>
                      <a
                        href={explorerAddress(item.curveAddress)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {shortAddress(item.curveAddress)}
                      </a>
                    </td>
                    <td>#{item.configId}</td>
                    <td>{shortAddress(item.creatorAddress)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </GlassPanel>
    </div>
  );
}
