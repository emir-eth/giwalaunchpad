"use client";

import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import { RouteLoading } from "@/components/ui/RouteLoading";

function lazyNamed<T extends ComponentType<object>>(
  loader: () => Promise<Record<string, T>>,
  name: keyof Awaited<ReturnType<typeof loader>> & string,
  label: string,
) {
  return dynamic(() => loader().then((mod) => ({ default: mod[name] })), {
    ssr: false,
    loading: () => <RouteLoading label={label} />,
  });
}

export const LazyLaunchForm = lazyNamed(
  () => import("@/components/launch/LaunchForm"),
  "LaunchForm",
  "Opening launch…",
);

export const LazyMarketsList = lazyNamed(
  () => import("@/components/markets/MarketsList"),
  "MarketsList",
  "Opening markets…",
);

export const LazySwapForm = lazyNamed(
  () => import("@/components/swap/SwapForm"),
  "SwapForm",
  "Opening swap…",
);

export const LazyFeesPanel = lazyNamed(
  () => import("@/components/fees/FeesPanel"),
  "FeesPanel",
  "Opening fees…",
);

export const LazyPortfolioPanel = lazyNamed(
  () => import("@/components/portfolio/PortfolioPanel"),
  "PortfolioPanel",
  "Opening portfolio…",
);

export const LazyGmBoard = lazyNamed(
  () => import("@/components/gm/GmBoard"),
  "GmBoard",
  "Opening GM / GN…",
);

export const LazyWalletLookup = lazyNamed(
  () => import("@/components/wallet/WalletLookup"),
  "WalletLookup",
  "Opening wallet lookup…",
);
