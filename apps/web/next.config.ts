import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@ammora-protocol/sdk", "@ammora-protocol/math"],
  experimental: {
    optimizePackageImports: [
      "@ammora-protocol/sdk",
      "wagmi",
      "viem",
      "@tanstack/react-query",
    ],
  },
  poweredByHeader: false,
};

export default nextConfig;
