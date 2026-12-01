import type { Address } from "viem";

/** Deployed Giwa Launchpad engagement contract on GIWA Sepolia. */
export const ENGAGEMENT_ADDRESS =
  "0x995b4eb737a58493097ea81d237d1dccf038d6f3" as Address;

/** Default shout / score fee in wei (0.0001 ETH). */
export const ENGAGEMENT_FEE_WEI = 100000000000000n;

export const GIWA_EXPLORER = "https://sepolia-explorer.giwa.io";
export const DATA_API_URL =
  process.env.NEXT_PUBLIC_AMMORA_DATA_API_URL ??
  "https://ammora-giwa-sepolia-data.fly.dev";

/** Ammora V4 auto-route deployment on GIWA Sepolia (SDK 0.3.9). */
export const LAUNCH_FACTORY =
  "0x35353a2Dab7426EcCAe6f5FB267702a542ab68fA" as Address;
export const CONFIG_REGISTRY =
  "0x6d043014972b87406C4757a5f2d655A24e0b0aF9" as Address;
export const WETH_ADDRESS =
  "0x4200000000000000000000000000000000000006" as Address;
export const FEE_POLICY =
  "0x17B44C14F640fD429740FA3220f47a567c62725C" as Address;

/**
 * Written into LaunchCreated.metadataURI so Markets can list only
 * tokens created through Giwa Launchpad (shared Ammora factory).
 */
export const APP_METADATA_URI = "giwa-launchpad:v1";
