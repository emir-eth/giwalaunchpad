import { NextResponse } from "next/server";
import { fetchWalletStats, normalizeAddress } from "@/lib/walletActivity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ address: string }> },
) {
  const { address: raw } = await ctx.params;
  const address = normalizeAddress(raw);
  if (!address) {
    return NextResponse.json(
      { error: "Enter a valid 0x wallet address" },
      { status: 400 },
    );
  }

  try {
    const stats = await fetchWalletStats(address);
    return NextResponse.json(stats);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Lookup failed";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
