import type { NextRequest } from "next/server";

import { holdersChartQueryFromSearch } from "@/lib/coingecko/params";
import { getCoinGeckoClient } from "@/lib/coingecko/singleton";
import { handle } from "@/lib/http/handle";

export async function GET(request: NextRequest, context: { params: Promise<{ mint: string }> }) {
  return handle(request, async () => {
    const { mint } = await context.params;
    const query = holdersChartQueryFromSearch(request.nextUrl.searchParams);
    return getCoinGeckoClient().getHoldersChart(mint, query);
  });
}
