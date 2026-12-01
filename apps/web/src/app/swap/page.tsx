"use client";

import { Suspense } from "react";
import { LazySwapForm } from "@/lib/lazy";
import { RouteLoading } from "@/components/ui/RouteLoading";

export default function SwapPage() {
  return (
    <Suspense fallback={<RouteLoading label="Opening swap…" />}>
      <LazySwapForm />
    </Suspense>
  );
}
