"use client";

import { http, createConfig, createStorage, cookieStorage } from "wagmi";
import { injected } from "@wagmi/connectors/injected";
import { giwaSepolia } from "./chain";

export const wagmiConfig = createConfig({
  chains: [giwaSepolia],
  connectors: [
    injected({
      target: "metaMask",
      shimDisconnect: true,
    }),
    injected({
      shimDisconnect: true,
    }),
  ],
  transports: {
    [giwaSepolia.id]: http(
      process.env.NEXT_PUBLIC_GIWA_RPC_URL ?? "https://sepolia-rpc.giwa.io",
    ),
  },
  ssr: true,
  storage: createStorage({
    storage: cookieStorage,
  }),
});

declare module "wagmi" {
  interface Register {
    config: typeof wagmiConfig;
  }
}
