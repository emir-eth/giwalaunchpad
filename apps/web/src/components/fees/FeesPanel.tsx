"use client";

import { useCallback, useEffect, useState } from "react";
import type { Address } from "viem";
import { erc20Abi, formatUnits, isAddress } from "viem";
import {
  useAccount,
  usePublicClient,
  useWriteContract,
  useWaitForTransactionReceipt,
} from "wagmi";
import { GlassPanel, PageHeader } from "@/components/ui/GlassPanel";
import {
  WETH_ADDRESS,
  feeVaultAbi,
  getClaimable,
  getFeeVault,
} from "@/lib/ammora/fees";
import { GIWA_CHAIN_ID } from "@/lib/chain";
import { explorerAddress, explorerTx, formatToken, shortAddress } from "@/lib/format";

type TokenRow = {
  token: Address;
  symbol: string;
  decimals: number;
  claimable: bigint;
};

export function FeesPanel() {
  const { address, isConnected, chainId } = useAccount();
  const publicClient = usePublicClient();
  const { writeContractAsync, data: hash, isPending } = useWriteContract();
  const { isLoading: confirming, isSuccess } = useWaitForTransactionReceipt({
    hash,
  });

  const [feeVault, setFeeVault] = useState<Address | null>(null);
  const [rows, setRows] = useState<TokenRow[]>([]);
  const [payout, setPayout] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const ready =
    isConnected && chainId === GIWA_CHAIN_ID && !!address && !!publicClient;

  const refresh = useCallback(async () => {
    if (!publicClient || !address) return;
    setLoading(true);
    setError(null);
    try {
      const vault = await getFeeVault(publicClient);
      setFeeVault(vault);

      const [claimable, symbol, decimals] = await Promise.all([
        getClaimable({
          client: publicClient,
          feeVault: vault,
          token: WETH_ADDRESS,
          beneficiary: address,
        }),
        publicClient
          .readContract({
            abi: erc20Abi,
            address: WETH_ADDRESS,
            functionName: "symbol",
          })
          .catch(() => "WETH"),
        publicClient
          .readContract({
            abi: erc20Abi,
            address: WETH_ADDRESS,
            functionName: "decimals",
          })
          .catch(() => 18),
      ]);

      setRows([
        {
          token: WETH_ADDRESS,
          symbol: String(symbol),
          decimals: Number(decimals),
          claimable,
        },
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load fees");
    } finally {
      setLoading(false);
    }
  }, [publicClient, address]);

  useEffect(() => {
    if (ready) void refresh();
  }, [ready, refresh, isSuccess]);

  useEffect(() => {
    if (address && !payout) setPayout(address);
  }, [address, payout]);

  async function claim(token: Address) {
    if (!address || !feeVault) return;
    setError(null);
    setStatus(null);
    const recipient = payout && isAddress(payout) ? (payout as Address) : address;
    try {
      await writeContractAsync({
        address: feeVault,
        abi: feeVaultAbi,
        functionName: "claim",
        args: [token, recipient],
      });
      setStatus("Claim submitted");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Claim failed");
    }
  }

  return (
    <div className="stack">
      <GlassPanel className="p-6">
        <PageHeader
          title="Fees"
          subtitle="Claim WETH fees from the Ammora FeeVault to your payout address."
        />

        {!ready && (
          <p className="status">Connect MetaMask on GIWA Sepolia to see your fees.</p>
        )}

        {ready && (
          <div className="stack">
            <div className="grid-2">
              <div className="field">
                <span className="field-label">Fee vault</span>
                <div className="field-value">
                  {feeVault ? (
                    <a
                      href={explorerAddress(feeVault)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {shortAddress(feeVault)}
                    </a>
                  ) : (
                    "Loading…"
                  )}
                </div>
              </div>
              <div className="field">
                <label htmlFor="payout">Payout address</label>
                <input
                  id="payout"
                  value={payout}
                  onChange={(e) => setPayout(e.target.value)}
                  placeholder="0x…"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <button className="btn btn-ghost" type="button" onClick={() => refresh()}>
                Refresh
              </button>
            </div>

            {loading && <p className="status">Loading fees…</p>}
            {error && <p className="status error">{error}</p>}
            {status && (
              <p className="status ok">
                {status}
                {hash && (
                  <>
                    {" · "}
                    <a href={explorerTx(hash)} target="_blank" rel="noreferrer">
                      {confirming ? "Confirming…" : isSuccess ? "Confirmed" : shortAddress(hash)}
                    </a>
                  </>
                )}
              </p>
            )}

            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>Token</th>
                    <th>Claimable</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.token}>
                      <td>
                        <a
                          href={explorerAddress(row.token)}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {row.symbol} · {shortAddress(row.token)}
                        </a>
                      </td>
                      <td>
                        {row.claimable === 0n
                          ? "0"
                          : formatToken(row.claimable, row.decimals)}
                        {row.claimable > 0n && (
                          <span className="faint">
                            {" "}
                            ({formatUnits(row.claimable, row.decimals)})
                          </span>
                        )}
                      </td>
                      <td>
                        <button
                          className="btn btn-primary"
                          type="button"
                          disabled={row.claimable === 0n || isPending || confirming}
                          onClick={() => claim(row.token)}
                        >
                          Claim
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </GlassPanel>
    </div>
  );
}
