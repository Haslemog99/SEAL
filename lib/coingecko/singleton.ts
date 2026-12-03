import "server-only";

import { CoinGeckoClient } from "@/lib/coingecko/client";
import { readServerConfig } from "@/lib/coingecko/config";

let singleton: CoinGeckoClient | undefined;

export function getCoinGeckoClient(): CoinGeckoClient {
  if (!singleton) {
    const config = readServerConfig();
    singleton = new CoinGeckoClient({
      apiKey: config.apiKey,
      rateLimitRpm: config.rateLimitRpm,
      cacheTtlMs: config.cacheTtlMs,
    });
  }
  return singleton;
}
