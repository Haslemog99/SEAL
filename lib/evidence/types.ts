export const EVIDENCE_SCHEMA_VERSION = 1 as const;

export const EVIDENCE_OPERATIONS = [
  "token_info",
  "top_holders",
  "holders_chart",
  "trades_range",
  "top_traders",
  "wallet_pnl",
  "token_pools",
  "pool_liquidity_events",
] as const;

export type EvidenceOperation = (typeof EVIDENCE_OPERATIONS)[number];

/**
 * One proxied CoinGecko call. `rawBody` is the response text we stored
 * (secrets removed when `redacted` is true). `bodySha256` is the SHA-256
 * of that stored text, not of a re-serialized JSON document.
 */
export type EvidenceCall = {
  schemaVersion: typeof EVIDENCE_SCHEMA_VERSION;
  id: string;
  source: "coingecko";
  operation: EvidenceOperation;
  method: "GET";
  /** URL path only. No host and no API key. */
  endpoint: string;
  params: {
    path: Record<string, string>;
    query: Record<string, string>;
  };
  /** When the upstream response was observed. Stable across cache hits. */
  requestedAt: string;
  /** When this record was handed to the caller. */
  servedAt: string;
  /** HTTP status, or 0 when the connection failed before a response. */
  httpStatus: number;
  rawBody: string;
  bodySha256: string;
  redacted: boolean;
  durationMs: number;
  cacheHit: boolean;
};

/**
 * A point-in-time bundle of captured calls. `packSha256` covers the citation
 * fields (including each `bodySha256`) and ignores volatile delivery fields
 * (`id`, `servedAt`, `durationMs`, `cacheHit`) plus the raw bodies themselves.
 * A verifier recomputes each body hash from `rawBody`, then recomputes the pack hash.
 */
export type EvidencePack = {
  schemaVersion: typeof EVIDENCE_SCHEMA_VERSION;
  subject: {
    network: "solana";
    mint: string;
  };
  observedAt: string;
  calls: EvidenceCall[];
  packSha256: string;
};
