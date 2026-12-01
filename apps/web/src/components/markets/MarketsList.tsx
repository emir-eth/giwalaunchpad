"use client";

import { useEffect, useState } from "react";
import type { AmmoraLaunchSummary } from "@ammora-protocol/sdk";
import { GlassPanel, PageHeader } from "@/components/ui/GlassPanel";
import { createDataClient } from "@/lib/ammora/data";
import { GIWA_CHAIN_ID } from "@/lib/chain";
import { explorerAddress, shortAddress } from "@/lib/format";

export function MarketsList() {
  const [items, setItems] = useState<AmmoraLaunchSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await createDataClient();
        const page = await data.getLaunches({ chainId: BigInt(GIWA_CHAIN_ID) });
        if (!cancelled) setItems(page.items);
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
  }, []);

  return (
    <div className="stack">
      <GlassPanel className="p-6">
        <PageHeader
          title="Markets"
          subtitle="Launches indexed on GIWA Sepolia."
        />
        {loading && <p className="status">Loading launches…</p>}
        {error && <p className="status error">{error}</p>}
        {!loading && !error && items.length === 0 && (
          <p className="status">No launches indexed yet.</p>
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
