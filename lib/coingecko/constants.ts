/** CoinGecko Pro API. The key travels in `x-cg-pro-api-key`, never in this URL. */
export const COINGECKO_PRO_BASE_URL = "https://pro-api.coingecko.com/api/v3";

/** GeckoTerminal network id. This is not the asset-platform id `solana` used elsewhere. */
export const SOLANA_NETWORK_ID = "solana";

export const COINGECKO_API_KEY_HEADER = "x-cg-pro-api-key";

export const DEFAULT_RATE_LIMIT_RPM = 450;
export const MAX_RATE_LIMIT_RPM = 500;
export const DEFAULT_CACHE_TTL_MS = 30_000;
export const MAX_CACHE_TTL_MS = 120_000;
