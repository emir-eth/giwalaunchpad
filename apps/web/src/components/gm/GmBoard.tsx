"use client";

import { useCallback, useEffect, useState } from "react";
import {
  decodeEventLog,
  type Address,
  type Hex,
  zeroAddress,
} from "viem";
import {
  useAccount,
  usePublicClient,
  useReadContract,
  useWriteContract,
  useWaitForTransactionReceipt,
} from "wagmi";
import { GlassPanel, PageHeader } from "@/components/ui/GlassPanel";
import { ENGAGEMENT_ADDRESS, ENGAGEMENT_FEE_WEI } from "@/lib/addresses";
import { engagementAbi } from "@/lib/engagementAbi";
import { GIWA_CHAIN_ID } from "@/lib/chain";
import { explorerTx, formatEth, shortAddress } from "@/lib/format";

type SaidItem = {
  speaker: Address;
  kind: number;
  message: string;
  timestamp: bigint;
  txHash: Hex;
};

export function GmBoard() {
  const { address, isConnected, chainId } = useAccount();
  const publicClient = usePublicClient();
  const deployed = ENGAGEMENT_ADDRESS.toLowerCase() !== zeroAddress;
  const { data: onchainFee } = useReadContract({
    address: ENGAGEMENT_ADDRESS,
    abi: engagementAbi,
    functionName: "fee",
    query: { enabled: deployed },
  });
  const fee = onchainFee ?? ENGAGEMENT_FEE_WEI;
  const { writeContractAsync, data: hash, isPending } = useWriteContract();
  const { isLoading: confirming, isSuccess } = useWaitForTransactionReceipt({
    hash,
  });
  const [message, setMessage] = useState("gm from Giwa Launchpad");
  const [feed, setFeed] = useState<SaidItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  const loadFeed = useCallback(async () => {
    if (!publicClient || !deployed) return;
    try {
      const latest = await publicClient.getBlockNumber();
      const fromBlock = latest > 8_000n ? latest - 8_000n : 0n;
      const logs = await publicClient.getLogs({
        address: ENGAGEMENT_ADDRESS,
        event: {
          type: "event",
          name: "Said",
          inputs: [
            { name: "speaker", type: "address", indexed: true },
            { name: "kind", type: "uint8", indexed: false },
            { name: "message", type: "string", indexed: false },
            { name: "timestamp", type: "uint256", indexed: false },
          ],
        },
        fromBlock,
        toBlock: latest,
      });
      const items = logs
        .map((log) => {
          const decoded = decodeEventLog({
            abi: engagementAbi,
            data: log.data,
            topics: log.topics,
          });
          if (decoded.eventName !== "Said") return null;
          return {
            speaker: decoded.args.speaker as Address,
            kind: Number(decoded.args.kind),
            message: decoded.args.message as string,
            timestamp: decoded.args.timestamp as bigint,
            txHash: log.transactionHash!,
          } satisfies SaidItem;
        })
        .filter(Boolean)
        .reverse()
        .slice(0, 40) as SaidItem[];
      setFeed(items);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load feed");
    }
  }, [publicClient, deployed]);

  useEffect(() => {
    void loadFeed();
  }, [loadFeed, isSuccess]);

  async function shout(kind: 0 | 1) {
    setError(null);
    try {
      await writeContractAsync({
        address: ENGAGEMENT_ADDRESS,
        abi: engagementAbi,
        functionName: "say",
        args: [kind, message.trim()],
        value: fee,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Transaction failed");
    }
  }

  const ready =
    deployed && isConnected && chainId === GIWA_CHAIN_ID && !!address;

  return (
    <div className="stack">
      <GlassPanel className="p-6">
        <PageHeader
          title="GM / GN"
          subtitle={`Say GM or GN on-chain. Costs ${formatEth(fee)} ETH.`}
        />
        {!deployed && (
          <p className="status error mb-4">
            Engagement contract isn’t live yet. Deploy under{" "}
            <code>/contracts</code>, then refresh.
          </p>
        )}
        <div className="field mb-4">
          <label htmlFor="gm-message">Message</label>
          <input
            id="gm-message"
            value={message}
            maxLength={140}
            onChange={(e) => setMessage(e.target.value)}
          />
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            className="btn btn-primary"
            disabled={!ready || isPending || confirming || !message.trim()}
            onClick={() => shout(0)}
          >
            Say GM
          </button>
          <button
            className="btn btn-accent"
            disabled={!ready || isPending || confirming || !message.trim()}
            onClick={() => shout(1)}
          >
            Say GN
          </button>
          <button className="btn btn-ghost" type="button" onClick={() => loadFeed()}>
            Refresh feed
          </button>
        </div>
        {hash && (
          <p className="status ok mt-4">
            <a href={explorerTx(hash)} target="_blank" rel="noreferrer">
              {confirming ? "Confirming…" : isSuccess ? "Confirmed" : "Submitted"}{" "}
              {shortAddress(hash)}
            </a>
          </p>
        )}
        {error && <p className="status error mt-4">{error}</p>}
      </GlassPanel>

      <GlassPanel className="p-6">
        <h2 className="font-display text-2xl mb-4">Feed</h2>
        {feed.length === 0 ? (
          <p className="muted">Nothing here yet. Be the first.</p>
        ) : (
          <ul className="stack" style={{ gap: 10 }}>
            {feed.map((item) => (
              <li key={`${item.txHash}-${item.timestamp}`} className="status">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong>{item.kind === 0 ? "GM" : "GN"}</strong>
                  <span className="faint text-sm">
                    {shortAddress(item.speaker)} ·{" "}
                    {new Date(Number(item.timestamp) * 1000).toLocaleString()}
                  </span>
                </div>
                <p className="mt-1 mb-0">{item.message}</p>
              </li>
            ))}
          </ul>
        )}
      </GlassPanel>
    </div>
  );
}
