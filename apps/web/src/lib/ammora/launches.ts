import type { Address, Hex, PublicClient } from "viem";
import { erc20Abi } from "viem";
import { APP_METADATA_URI, LAUNCH_FACTORY } from "../addresses";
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
  metadataURI: string;
  name: string;
  symbol: string;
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

const CACHE_KEY = "giwa-launchpad:launches-v3";
const API_TIMEOUT_MS = 2_000;
const LOG_CHUNK = 8_000n;
const LOG_LOOKBACK = 16_000n;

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
    // ignore
  }
}

function isAppLaunch(metadataURI: string | null | undefined) {
  return (metadataURI ?? "").trim() === APP_METADATA_URI;
}

const REGISTRY_KEY = "giwa-launchpad:app-token-registry";

/** Remember a token launched / owned via this app (covers pre-tag launches). */
export function rememberAppTokens(addresses: Address[]) {
  if (typeof window === "undefined" || addresses.length === 0) return;
  try {
    const prev = new Set(readAppTokenRegistry());
    for (const a of addresses) prev.add(a.toLowerCase());
    localStorage.setItem(REGISTRY_KEY, JSON.stringify([...prev]));
  } catch {
    // ignore
  }
}

export function readAppTokenRegistry(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(REGISTRY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.map((x) => String(x).toLowerCase())
      : [];
  } catch {
    return [];
  }
}

async function enrichMeta(
  client: PublicClient,
  items: Omit<LaunchItem, "name" | "symbol">[],
): Promise<LaunchItem[]> {
  const out: LaunchItem[] = [];
  for (let i = 0; i < items.length; i += 3) {
    const chunk = items.slice(i, i + 3);
    const enriched = await Promise.all(
      chunk.map(async (item) => {
        const [name, symbol] = await Promise.all([
          client
            .readContract({
              abi: erc20Abi,
              address: item.address,
              functionName: "name",
            })
            .catch(() => "Unknown"),
          client
            .readContract({
              abi: erc20Abi,
              address: item.address,
              functionName: "symbol",
            })
            .catch(() => "???"),
        ]);
        return {
          ...item,
          name: String(name),
          symbol: String(symbol),
        };
      }),
    );
    out.push(...enriched);
    if (i + 3 < items.length) {
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  return out;
}

async function fetchFromApi(
  creator?: Address,
): Promise<Omit<LaunchItem, "name" | "symbol">[]> {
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
    metadataURI: item.metadataUri ?? "",
  }));
}

async function fetchFromChain(
  client: PublicClient,
  creator?: Address,
): Promise<Omit<LaunchItem, "name" | "symbol">[]> {
  const latest = await client.getBlockNumber();
  const fromFloor = latest > LOG_LOOKBACK ? latest - LOG_LOOKBACK : 0n;
  const items: Omit<LaunchItem, "name" | "symbol">[] = [];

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
        metadataURI: log.args.metadataURI ?? "",
      });
    }

    if (start === fromFloor) break;
    to = start - 1n;
  }

  return items.reverse();
}

/**
 * Chain-first for app markets (metadataURI lives in LaunchCreated logs).
 * `fromApp` keeps: tagged launches, local registry, and optionally `includeCreator`.
 */
export async function fetchLaunches(params: {
  client: PublicClient;
  creator?: Address;
  /** Giwa Launchpad markets / swap list. */
  fromApp?: boolean;
  /** Also keep this wallet’s launches (legacy untagged tokens). */
  includeCreator?: Address;
}): Promise<{ items: LaunchItem[]; source: "api" | "chain" }> {
  const { client, creator, fromApp = false, includeCreator } = params;

  const chainPromise = fetchFromChain(client, creator);
  const apiPromise = fetchFromApi(creator).catch(() => null);

  let raw: Omit<LaunchItem, "name" | "symbol">[];
  let source: "api" | "chain";

  // App lists need on-chain metadataURI; Data API often omits / blanks it.
  if (fromApp) {
    raw = await chainPromise;
    source = "chain";
  } else {
    const apiRace = await Promise.race([
      apiPromise,
      new Promise<null>((resolve) =>
        setTimeout(() => resolve(null), API_TIMEOUT_MS),
      ),
    ]);
    if (apiRace && apiRace.length > 0) {
      raw = apiRace;
      source = "api";
    } else {
      raw = await chainPromise;
      source = "chain";
    }
  }

  if (fromApp) {
    const registry = new Set(readAppTokenRegistry());
    const creatorLc = includeCreator?.toLowerCase();
    raw = raw.filter((item) => {
      if (isAppLaunch(item.metadataURI)) return true;
      if (registry.has(item.address.toLowerCase())) return true;
      if (
        creatorLc &&
        item.creatorAddress.toLowerCase() === creatorLc
      ) {
        return true;
      }
      return false;
    });
  }

  const items = await enrichMeta(client, raw);
  if (fromApp) {
    rememberAppTokens(items.map((i) => i.address));
    if (!creator) writeCache(items);
  }
  return { items, source };
}

export function peekLaunchCache(): LaunchItem[] {
  return readCache() ?? [];
}

export function labelLaunch(item: LaunchItem) {
  if (item.symbol && item.symbol !== "???") {
    return `${item.symbol} · ${item.name}`;
  }
  return item.name !== "Unknown" ? item.name : item.address;
}
