import { SOLANA_NETWORK_ID } from "@/lib/coingecko/constants";

/**
 * Paths confirmed against CoinGecko docs on 3 Dec 2026.
 * Path-parameter names differ by endpoint (`address`, `token_address`, `network_id`);
 * the URL segment is the same network id `solana`.
 *
 * Wallet PnL is not nested under `/onchain/networks/{network}`.
 */

function tokenPath(mint: string, suffix: string): string {
  return `/onchain/networks/${SOLANA_NETWORK_ID}/tokens/${encodeURIComponent(mint)}${suffix}`;
}

export const endpoints = {
  tokenInfo: (mint: string) => tokenPath(mint, "/info"),
  topHolders: (mint: string) => tokenPath(mint, "/top_holders"),
  holdersChart: (mint: string) => tokenPath(mint, "/holders_chart"),
  tradesRange: (mint: string) => tokenPath(mint, "/trades/range"),
  topTraders: (mint: string) => tokenPath(mint, "/top_traders"),
  tokenPools: (mint: string) => tokenPath(mint, "/pools"),
  walletPnl: (wallet: string) => `/onchain/wallets/${encodeURIComponent(wallet)}/pnl`,
  liquidityEvents: (pool: string) =>
    `/onchain/networks/${SOLANA_NETWORK_ID}/pools/${encodeURIComponent(pool)}/liquidity_events`,
};
