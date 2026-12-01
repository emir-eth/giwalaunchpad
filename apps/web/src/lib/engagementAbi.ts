export const engagementAbi = [
  {
    type: "constructor",
    inputs: [{ name: "fee_", type: "uint256" }],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "fee",
    inputs: [],
    outputs: [{ type: "uint256" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "bestScore",
    inputs: [{ name: "player", type: "address" }],
    outputs: [{ type: "uint256" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "getLeaderboard",
    inputs: [],
    outputs: [
      {
        type: "tuple[20]",
        components: [
          { name: "player", type: "address" },
          { name: "score", type: "uint256" },
        ],
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "say",
    inputs: [
      { name: "kind", type: "uint8" },
      { name: "message", type: "string" },
    ],
    outputs: [],
    stateMutability: "payable",
  },
  {
    type: "function",
    name: "submitScore",
    inputs: [{ name: "score", type: "uint256" }],
    outputs: [],
    stateMutability: "payable",
  },
  {
    type: "event",
    name: "Said",
    inputs: [
      { name: "speaker", type: "address", indexed: true },
      { name: "kind", type: "uint8", indexed: false },
      { name: "message", type: "string", indexed: false },
      { name: "timestamp", type: "uint256", indexed: false },
    ],
  },
  {
    type: "event",
    name: "ScoreSubmitted",
    inputs: [
      { name: "player", type: "address", indexed: true },
      { name: "score", type: "uint256", indexed: false },
      { name: "best", type: "uint256", indexed: false },
      { name: "timestamp", type: "uint256", indexed: false },
    ],
  },
] as const;
