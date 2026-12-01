import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const solc = require("solc");

const root = dirname(fileURLToPath(import.meta.url));
const contractsRoot = join(root, "..");
const sourcePath = join(contractsRoot, "src", "GiwaLaunchpadEngagement.sol");
const source = readFileSync(sourcePath, "utf8");

const input = {
  language: "Solidity",
  sources: {
    "GiwaLaunchpadEngagement.sol": { content: source },
  },
  settings: {
    optimizer: { enabled: true, runs: 200 },
    outputSelection: {
      "*": {
        "*": ["abi", "evm.bytecode.object"],
      },
    },
  },
};

const output = JSON.parse(solc.compile(JSON.stringify(input)));
if (output.errors?.some((e) => e.severity === "error")) {
  console.error(output.errors);
  process.exit(1);
}

const artifact = output.contracts["GiwaLaunchpadEngagement.sol"].GiwaLaunchpadEngagement;
const outDir = join(contractsRoot, "out");
mkdirSync(outDir, { recursive: true });
const payload = {
  abi: artifact.abi,
  bytecode: `0x${artifact.evm.bytecode.object}`,
};
writeFileSync(join(outDir, "GiwaLaunchpadEngagement.json"), JSON.stringify(payload, null, 2));
console.log("Wrote contracts/out/GiwaLaunchpadEngagement.json");
