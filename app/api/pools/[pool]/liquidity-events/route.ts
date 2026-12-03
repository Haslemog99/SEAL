import type { NextRequest } from "next/server";

import { liquidityEventsQueryFromSearch } from "@/lib/coingecko/params";
import { getCoinGeckoClient } from "@/lib/coingecko/singleton";
import { handle } from "@/lib/http/handle";

export async function GET(request: NextRequest, context: { params: Promise<{ pool: string }> }) {
  return handle(request, async () => {
    const { pool } = await context.params;
    const query = liquidityEventsQueryFromSearch(request.nextUrl.searchParams);
    return getCoinGeckoClient().getPoolLiquidityEvents(pool, query);
  });
}
