import { fallback, http } from "viem";

const primary =
  process.env.NEXT_PUBLIC_GIWA_RPC_URL?.trim() || "https://sepolia-rpc.giwa.io";

const backups = [
  "https://sepolia-rpc.giwa.io",
  "https://sepolia-rpc-flashblocks.giwa.io",
].filter((url, i, arr) => url !== primary && arr.indexOf(url) === i);

/** Batched + fallback transports to reduce public RPC 429s. */
export function giwaTransport() {
  const endpoints = [primary, ...backups];
  return fallback(
    endpoints.map((url) =>
      http(url, {
        batch: true,
        retryCount: 3,
        retryDelay: 700,
        timeout: 20_000,
      }),
    ),
    { rank: false },
  );
}

export const GIWA_RPC_URLS = [primary, ...backups];
