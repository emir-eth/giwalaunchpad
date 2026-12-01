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
  const [source, setSource] = useState<string | null>(null);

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
        setSource(result.source);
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
          subtitle="Launches on GIWA Sepolia — Data API when up, otherwise factory logs on-chain."
        />
        {loading && items.length === 0 && (
          <p className="status">Loading launches…</p>
        )}
        {loading && items.length > 0 && (
          <p className="status">Refreshing launches…</p>
        )}
        {error && <p className="status error">{error}</p>}
        {!loading && !error && items.length === 0 && (
          <p className="status">No launches found in the recent on-chain window.</p>
        )}
        {source && items.length > 0 && (
          <p className="muted text-sm mb-3">
            Source: {source === "api" ? "Ammora Data API" : "on-chain factory logs"}
          </p>
        )}
        {items.length > 0 && (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Token</th>
                  <th>Curve</th>
                  <th>Config</th>
                  <th>Status</th>
                  <th>Creator</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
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
                    <td>
                      <span className="pill">{item.status}</span>
                    </td>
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
