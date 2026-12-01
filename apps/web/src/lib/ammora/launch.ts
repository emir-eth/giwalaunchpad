import type { Address, Hash, Hex, PublicClient, TransactionReceipt, WalletClient } from "viem";
import { CONFIG_REGISTRY, LAUNCH_FACTORY } from "../addresses";

export const launchContracts = {
  factory: LAUNCH_FACTORY,
  configRegistry: CONFIG_REGISTRY,
} as const;

export async function loadConfig(client: PublicClient, configId: bigint) {
  const { getAmmoraV4ConfigAtBlock } = await import("@ammora-protocol/sdk");
  const blockNumber = await client.getBlockNumber();
  return getAmmoraV4ConfigAtBlock(
    client,
    launchContracts.configRegistry,
    configId,
    blockNumber,
  );
}

export async function sendLaunch(params: {
  publicClient: PublicClient;
  walletClient: WalletClient;
  account: Address;
  name: string;
  symbol: string;
  metadataURI: string;
  configId: bigint;
}) {
  const {
    buildCreateAmmoraV4Launch,
    parseAmmoraV4LaunchCreatedReceipt,
  } = await import("@ammora-protocol/sdk");

  const selected = await loadConfig(params.publicClient, params.configId);
  if (!selected.enabled) {
    throw new Error(`Config #${params.configId} is disabled`);
  }

  const tx = buildCreateAmmoraV4Launch(
    {
      name: params.name,
      symbol: params.symbol,
      metadataURI: params.metadataURI,
      creatorMetadataURI: params.metadataURI,
      tokenDecimals: selected.config.tokenDecimals,
    },
    params.configId,
    selected.config.poolCreationFee,
  );

  const hash = await params.walletClient.sendTransaction({
    account: params.account,
    chain: params.walletClient.chain,
    to: launchContracts.factory,
    data: tx.data,
    value: tx.value,
  });

  const receipt = await params.publicClient.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") {
    throw new Error(`Launch reverted: ${hash}`);
  }

  const created = parseAmmoraV4LaunchCreatedReceipt(
    receipt as TransactionReceipt,
    launchContracts.factory,
  );

  return { hash: hash as Hash, created, configHash: selected.configHash as Hex };
}
