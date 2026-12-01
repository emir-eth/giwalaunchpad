import { DATA_API_URL } from "../addresses";

export async function createDataClient() {
  const { AmmoraDataApiClient } = await import("@ammora-protocol/sdk");
  return new AmmoraDataApiClient(DATA_API_URL);
}
