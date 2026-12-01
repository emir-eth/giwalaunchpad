import type { Address, PublicClient } from "viem";
import { LAUNCH_FACTORY, WETH_ADDRESS } from "../addresses";

export { WETH_ADDRESS };

const launchFactoryAbi = [
  {
    type: "function",
    name: "feeVault",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "address" }],
  },
] as const;

export const feeVaultAbi = [
  {
    type: "function",
    name: "claimable",
    stateMutability: "view",
    inputs: [
      { name: "token", type: "address" },
      { name: "beneficiary", type: "address" },
    ],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "claim",
    stateMutability: "nonpayable",
    inputs: [
      { name: "token", type: "address" },
      { name: "recipient", type: "address" },
    ],
    outputs: [{ name: "amount", type: "uint256" }],
  },
] as const;

export async function getFeeVault(client: PublicClient): Promise<Address> {
  return client.readContract({
    abi: launchFactoryAbi,
    address: LAUNCH_FACTORY,
    functionName: "feeVault",
  });
}

export async function getClaimable(params: {
  client: PublicClient;
  feeVault: Address;
  token: Address;
  beneficiary: Address;
}): Promise<bigint> {
  return params.client.readContract({
    abi: feeVaultAbi,
    address: params.feeVault,
    functionName: "claimable",
    args: [params.token, params.beneficiary],
  });
}
