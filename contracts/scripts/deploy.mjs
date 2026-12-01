import "dotenv/config";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  createPublicClient,
  createWalletClient,
  defineChain,
  http,
  parseEther,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";

const root = dirname(fileURLToPath(import.meta.url));
const artifact = JSON.parse(
  readFileSync(join(root, "..", "out", "GiwaLaunchpadEngagement.json"), "utf8"),
);

const privateKey = process.env.AMMORA_PRIVATE_KEY?.trim();
if (!privateKey || !/^0x[0-9a-fA-F]{64}$/.test(privateKey)) {
  throw new Error("Set AMMORA_PRIVATE_KEY to a 0x-prefixed testnet key");
}

const rpcUrl = process.env.AMMORA_RPC_URL?.trim() || "https://sepolia-rpc.giwa.io";
const feeWei = BigInt(
  process.env.GIWA_LAUNCHPAD_FEE_WEI?.trim() || String(parseEther("0.0001")),
);

const giwaSepolia = defineChain({
  id: 91342,
  name: "GIWA Sepolia",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: { default: { http: [rpcUrl] } },
  blockExplorers: {
    default: { name: "Blockscout", url: "https://sepolia-explorer.giwa.io" },
  },
  testnet: true,
});

const account = privateKeyToAccount(privateKey);
const publicClient = createPublicClient({ chain: giwaSepolia, transport: http(rpcUrl) });
const walletClient = createWalletClient({
  account,
  chain: giwaSepolia,
  transport: http(rpcUrl),
});

const hash = await walletClient.deployContract({
  abi: artifact.abi,
  bytecode: artifact.bytecode,
  args: [feeWei],
});
console.log("deploy tx", hash);
const receipt = await publicClient.waitForTransactionReceipt({ hash });
if (receipt.status !== "success" || !receipt.contractAddress) {
  throw new Error("Deploy failed");
}

const address = receipt.contractAddress;
console.log("GiwaLaunchpadEngagement", address);

const webAddresses = join(root, "..", "..", "apps", "web", "src", "lib", "addresses.ts");
const current = readFileSync(webAddresses, "utf8");
const next = current
  .replace(
    /export const ENGAGEMENT_ADDRESS = "0x[0-9a-fA-F]+" as Address;/,
    `export const ENGAGEMENT_ADDRESS = ${JSON.stringify(address)} as Address;`,
  )
  .replace(
    /export const ENGAGEMENT_FEE_WEI = \d+n;/,
    `export const ENGAGEMENT_FEE_WEI = ${feeWei.toString()}n;`,
  );
writeFileSync(webAddresses, next);
console.log("Updated apps/web/src/lib/addresses.ts");
