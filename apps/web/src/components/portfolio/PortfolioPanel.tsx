"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { Address } from "viem";
import { useAccount, usePublicClient } from "wagmi";
import { GlassPanel, PageHeader } from "@/components/ui/GlassPanel";
import {
  WETH_ADDRESS,
  getClaimable,
  getFeeVault,
} from "@/lib/ammora/fees";
import {
  fetchLaunches,
  rememberAppTokens,
  type LaunchItem,
} from "@/lib/ammora/launches";
import { GIWA_CHAIN_ID } from "@/lib/chain";
import { explorerAddress, formatToken, shortAddress } from "@/lib/format";

export function PortfolioPanel() {
  const { address, isConnected, chainId } = useAccount();
  const publicClient = usePublicClient();
  const [launches, setLaunches] = useState<LaunchItem[]>([]);
  const [partnerLaunches, setPartnerLaunches] = useState<LaunchItem[]>([]);
  const [wethClaimable, setWethClaimable] = useState<bigint | null>(null);
  const [feeVault, setFeeVault] = useState<Address | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ready =
    isConnected && chainId === GIWA_CHAIN_ID && !!address && !!publicClient;

  const refresh = useCallback(async () => {
    if (!address || !publicClient) return;
    setLoading(true);
    setError(null);
    try {
      const all = await fetchLaunches({ client: publicClient });
      const mine = all.items.filter(
        (item) => item.creatorAddress.toLowerCase() === address.toLowerCase(),
      );
      rememberAppTokens(mine.map((item) => item.address));
      setLaunches(mine);
      setPartnerLaunches(
        all.items.filter(
          (item) =>
            item.partnerAddress &&
            item.partnerAddress.toLowerCase() === address.toLowerCase() &&
            item.creatorAddress.toLowerCase() !== address.toLowerCase(),
        ),
      );

      const vault = await getFeeVault(publicClient);
      setFeeVault(vault);
      const owed = await getClaimable({
        client: publicClient,
        feeVault: vault,
        token: WETH_ADDRESS,
        beneficiary: address,
      });
      setWethClaimable(owed);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load portfolio");
    } finally {
      setLoading(false);
    }
  }, [address, publicClient]);

  useEffect(() => {
    if (ready) void refresh();
  }, [ready, refresh]);

  return (
    <div className="stack">
      <GlassPanel className="p-6">
        <PageHeader
          title="Portfolio"
          subtitle="Launches you made or partnered on, plus claimable WETH."
        />

        {!ready && (
          <p className="status">Connect MetaMask on GIWA Sepolia to load this.</p>
        )}

        {ready && (
          <div className="stack">
            <div className="grid-3">
              <div className="glass p-4">
                <p className="eyebrow">As creator</p>
                <p className="font-display text-3xl mt-2">{launches.length}</p>
                <p className="muted text-sm">Launches</p>
              </div>
              <div className="glass p-4">
                <p className="eyebrow">As partner</p>
                <p className="font-display text-3xl mt-2">{partnerLaunches.length}</p>
                <p className="muted text-sm">Launches</p>
              </div>
              <div className="glass p-4">
                <p className="eyebrow">Claimable WETH</p>
                <p className="font-display text-3xl mt-2">
                  {wethClaimable === null ? "—" : formatToken(wethClaimable, 18)}
                </p>
                <p className="muted text-sm">
                  <Link href="/fees" className="quiet-link" style={{ color: "var(--accent)" }}>
                    Open Fees →
                  </Link>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <button className="btn btn-ghost" type="button" onClick={() => refresh()}>
                Refresh
              </button>
              <Link href="/fees" className="btn btn-primary">
                Claim fees
              </Link>
              <Link href="/launch" className="btn btn-ghost">
                Launch token
              </Link>
            </div>

            {loading && <p className="status">Loading portfolio…</p>}
            {error && <p className="status error">{error}</p>}

            {feeVault && (
              <p className="muted text-sm">
                FeeVault{" "}
                <a href={explorerAddress(feeVault)} target="_blank" rel="noreferrer">
                  {shortAddress(feeVault)}
                </a>
              </p>
            )}

            <h2 className="font-display text-2xl mt-2">Your launches</h2>
            {launches.length === 0 && !loading ? (
              <p className="status">No launches from this wallet yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Symbol</th>
                      <th>Token</th>
                      <th>Curve</th>
                      <th>Config</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {launches.map((item) => (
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
                        <td>
                          <span className="pill">{item.status}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {partnerLaunches.length > 0 && (
              <>
                <h2 className="font-display text-2xl mt-2">Partner launches</h2>
                <div className="overflow-x-auto">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Symbol</th>
                        <th>Token</th>
                        <th>Creator</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {partnerLaunches.map((item) => (
                        <tr key={`p-${item.id}`}>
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
                          <td>{shortAddress(item.creatorAddress)}</td>
                          <td>
                            <span className="pill">{item.status}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}
      </GlassPanel>
    </div>
  );
}
