import type { NextRequest } from "next/server";

import { walletPnlQueryFromSearch } from "@/lib/coingecko/params";
import { getCoinGeckoClient } from "@/lib/coingecko/singleton";
import { handle } from "@/lib/http/handle";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ address: string }> },
) {
  return handle(request, async () => {
    const { address } = await context.params;
    const query = walletPnlQueryFromSearch(request.nextUrl.searchParams);
    return getCoinGeckoClient().getWalletPnl(address, query);
  });
}
