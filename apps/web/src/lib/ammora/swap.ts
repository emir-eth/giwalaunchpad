import type { PublicClient } from "viem";
import { GIWA_CHAIN_ID } from "../chain";

export async function createSwapClient(client: PublicClient) {
  const { AmmoraSwapClient, giwaSepoliaAutoRouteDeployment } = await import(
    "@ammora-protocol/sdk"
  );
  return AmmoraSwapClient.create(client, {
    deploymentCatalog: {
      [GIWA_CHAIN_ID]: giwaSepoliaAutoRouteDeployment,
    },
  });
}
