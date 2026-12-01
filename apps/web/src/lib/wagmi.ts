"use client";

import { createConfig, createStorage, cookieStorage } from "wagmi";
import { injected } from "@wagmi/connectors/injected";
import { giwaSepolia } from "./chain";
import { giwaTransport } from "./rpc";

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
    [giwaSepolia.id]: giwaTransport(),
  },
  ssr: true,
  storage: createStorage({
    storage: cookieStorage,
  }),
  pollingInterval: 8_000,
});

declare module "wagmi" {
  interface Register {
    config: typeof wagmiConfig;
  }
}
