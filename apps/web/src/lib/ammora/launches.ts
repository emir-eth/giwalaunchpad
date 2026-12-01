import type { Address, Hex, PublicClient } from "viem";
import { LAUNCH_FACTORY } from "../addresses";
import { GIWA_CHAIN_ID } from "../chain";
import { createDataClient } from "./data";

export type LaunchItem = {
  id: string;
  address: Address;
  curveAddress: Address;
  creatorAddress: Address;
  partnerAddress: Address | null;
  configId: string;
  status: "ACTIVE" | "PENDING" | "UNKNOWN";
  createdTxHash: Hex;
  source: "api" | "chain";
};

const launchCreatedEvent = {
  type: "event",
  name: "LaunchCreated",
  inputs: [
    { indexed: true, name: "token", type: "address" },
    { indexed: true, name: "curve", type: "address" },
    { indexed: true, name: "creator", type: "address" },
    { indexed: false, name: "configId", type: "uint256" },
    { indexed: false, name: "configHash", type: "bytes32" },
    { indexed: false, name: "protocolVersion", type: "uint16" },
    { indexed: false, name: "metadataURI", type: "string" },
  ],
} as const;

const CACHE_KEY = "giwa-launchpad:launches-v1";
const API_TIMEOUT_MS = 7_000;
const LOG_CHUNK = 8_000n;
const LOG_LOOKBACK = 48_000n;

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out`)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

function readCache(): LaunchItem[] | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as LaunchItem[];
  } catch {
    return null;
  }
}

function writeCache(items: LaunchItem[]) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(CACHE_KEY, JSON.stringify(items));
  } catch {
    // ignore quota
  }
}

async function fetchFromApi(creator?: Address): Promise<LaunchItem[]> {
  const data = await createDataClient();
  const page = await withTimeout(
    data.getLaunches({
      chainId: BigInt(GIWA_CHAIN_ID),
      ...(creator ? { creator } : {}),
    }),
    API_TIMEOUT_MS,
    "Data API",
  );
  return page.items.map((item) => ({
    id: item.id,
    address: item.address,
    curveAddress: item.curveAddress,
    creatorAddress: item.creatorAddress,
    partnerAddress: item.partnerAddress,
    configId: String(item.configId),
    status: item.status === "PENDING" ? "PENDING" : "ACTIVE",
    createdTxHash: item.createdTxHash,
    source: "api" as const,
  }));
}

async function fetchFromChain(
  client: PublicClient,
  creator?: Address,
): Promise<LaunchItem[]> {
  const latest = await client.getBlockNumber();
  const fromFloor = latest > LOG_LOOKBACK ? latest - LOG_LOOKBACK : 0n;
  const items: LaunchItem[] = [];

  for (let to = latest; to >= fromFloor; ) {
    const from = to >= LOG_CHUNK ? to - LOG_CHUNK + 1n : fromFloor;
    const start = from < fromFloor ? fromFloor : from;
    const logs = await client.getLogs({
      address: LAUNCH_FACTORY,
      event: launchCreatedEvent,
      args: creator ? { creator } : undefined,
      fromBlock: start,
      toBlock: to,
    });

    for (const log of logs) {
      const token = log.args.token;
      const curve = log.args.curve;
      const creatorAddr = log.args.creator;
      const configId = log.args.configId;
      if (!token || !curve || !creatorAddr || configId === undefined) continue;
      const txHash = (log.transactionHash ?? "0x") as Hex;
      items.push({
        id: `${token}-${txHash}`,
        address: token,
        curveAddress: curve,
        creatorAddress: creatorAddr,
        partnerAddress: null,
        configId: configId.toString(),
        status: "ACTIVE",
        createdTxHash: txHash,
        source: "chain",
      });
    }

    if (start === fromFloor) break;
    to = start - 1n;
  }

  // newest first
  return items.reverse();
}

/** Data API first (short timeout); on-chain factory logs as fallback. */
export async function fetchLaunches(params: {
  client: PublicClient;
  creator?: Address;
  useCache?: boolean;
}): Promise<{ items: LaunchItem[]; source: "api" | "chain" | "cache" }> {
  const { client, creator, useCache = true } = params;

  if (useCache && !creator) {
    const cached = readCache();
    if (cached?.length) {
      // refresh in background pattern: return cache then caller can re-fetch
      // here we still do a live fetch below; cache only soft-starts UX via optional peek
    }
  }

  try {
    const apiItems = await fetchFromApi(creator);
    if (!creator) writeCache(apiItems);
    return { items: apiItems, source: "api" };
  } catch {
    // Data API is often down / cold on Fly — fall through to chain.
  }

  const chainItems = await fetchFromChain(client, creator);
  if (!creator) writeCache(chainItems);
  return { items: chainItems, source: "chain" };
}

export function peekLaunchCache(): LaunchItem[] {
  return readCache() ?? [];
}
