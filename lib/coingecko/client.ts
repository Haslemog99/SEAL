import "server-only";

import { TtlCache } from "@/lib/coingecko/cache";
import {
  COINGECKO_API_KEY_HEADER,
  COINGECKO_PRO_BASE_URL,
  DEFAULT_CACHE_TTL_MS,
  DEFAULT_RATE_LIMIT_RPM,
  SOLANA_NETWORK_ID,
} from "@/lib/coingecko/constants";
import { endpoints } from "@/lib/coingecko/endpoints";
import { CoinGeckoError, classifyUpstreamStatus } from "@/lib/coingecko/errors";
import {
  buildHoldersChartQuery,
  buildLiquidityEventsQuery,
  buildTokenPoolsQuery,
  buildTopHoldersQuery,
  buildTopTradersQuery,
  buildTradesRangeQuery,
  buildWalletPnlQuery,
  type HoldersChartQuery,
  type LiquidityEventsQuery,
  type TokenPoolsQuery,
  type TopHoldersQuery,
  type TopTradersQuery,
  type TradesRangeQuery,
  type WalletPnlQuery,
} from "@/lib/coingecko/params";
import { SlidingWindowRateLimiter } from "@/lib/coingecko/rate-limit";
import type {
  HoldersChartResponse,
  LiquidityEventsResponse,
  TokenInfoResponse,
  TokenPoolsResponse,
  TopHoldersResponse,
  TopTradersResponse,
  TradesRangeResponse,
  WalletPnlResponse,
} from "@/lib/coingecko/types";
import { captureResponse } from "@/lib/evidence/capture";
import type { EvidenceCall, EvidenceOperation } from "@/lib/evidence/types";
import { requireSolanaAddress } from "@/lib/validation/input-error";

export type CapturedCall<T> = {
  evidence: EvidenceCall;
  data: T;
};

export type CoinGeckoClientOptions = {
  apiKey?: string;
  fetchImpl?: typeof fetch;
  now?: () => number;
  rateLimitRpm?: number;
  cacheTtlMs?: number;
  cacheMaxEntries?: number;
  timeoutMs?: number;
};

type RequestSpec = {
  operation: EvidenceOperation;
  endpoint: string;
  path: Record<string, string>;
  query: Record<string, string>;
};

const LOCAL_RATE_LIMIT_MESSAGE =
  "SEAL is pausing CoinGecko calls to stay under the Analyst plan limit. Retry shortly.";

export class CoinGeckoClient {
  private readonly apiKey?: string;
  private readonly fetchImpl: typeof fetch;
  private readonly now: () => number;
  private readonly timeoutMs: number;
  private readonly limiter: SlidingWindowRateLimiter;
  private readonly cache: TtlCache<CapturedCall<unknown>>;
  private readonly inflight = new Map<string, Promise<CapturedCall<unknown>>>();

  constructor(options: CoinGeckoClientOptions = {}) {
    this.apiKey = options.apiKey?.trim() || undefined;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.now = options.now ?? Date.now;
    this.timeoutMs = options.timeoutMs ?? 15_000;
    const rpm = options.rateLimitRpm ?? DEFAULT_RATE_LIMIT_RPM;
    this.limiter = new SlidingWindowRateLimiter(rpm, 60_000, this.now);
    this.cache = new TtlCache(
      options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS,
      options.cacheMaxEntries ?? 100,
      this.now,
    );
  }

  hasApiKey(): boolean {
    return this.apiKey !== undefined;
  }

  async getTokenInfo(mint: string): Promise<CapturedCall<TokenInfoResponse>> {
    const address = requireSolanaAddress(mint, "Mint");
    return this.request({
      operation: "token_info",
      endpoint: endpoints.tokenInfo(address),
      path: { network: SOLANA_NETWORK_ID, address },
      query: {},
    });
  }

  async getTopHolders(
    mint: string,
    query: TopHoldersQuery = {},
  ): Promise<CapturedCall<TopHoldersResponse>> {
    const address = requireSolanaAddress(mint, "Mint");
    return this.request({
      operation: "top_holders",
      endpoint: endpoints.topHolders(address),
      path: { network: SOLANA_NETWORK_ID, address },
      query: buildTopHoldersQuery(query),
    });
  }

  async getHoldersChart(
    mint: string,
    query: HoldersChartQuery = {},
  ): Promise<CapturedCall<HoldersChartResponse>> {
    const address = requireSolanaAddress(mint, "Mint");
    return this.request({
      operation: "holders_chart",
      endpoint: endpoints.holdersChart(address),
      path: { network: SOLANA_NETWORK_ID, token_address: address },
      query: buildHoldersChartQuery(query),
    });
  }

  async getTradesRange(
    mint: string,
    query: TradesRangeQuery,
  ): Promise<CapturedCall<TradesRangeResponse>> {
    const address = requireSolanaAddress(mint, "Mint");
    return this.request({
      operation: "trades_range",
      endpoint: endpoints.tradesRange(address),
      path: { network: SOLANA_NETWORK_ID, token_address: address },
      query: buildTradesRangeQuery(query, new Date(this.now())),
    });
  }

  async getTopTraders(
    mint: string,
    query: TopTradersQuery = {},
  ): Promise<CapturedCall<TopTradersResponse>> {
    const address = requireSolanaAddress(mint, "Mint");
    return this.request({
      operation: "top_traders",
      endpoint: endpoints.topTraders(address),
      path: { network_id: SOLANA_NETWORK_ID, token_address: address },
      query: buildTopTradersQuery(query),
    });
  }

  async getWalletPnl(
    wallet: string,
    query: WalletPnlQuery = {},
  ): Promise<CapturedCall<WalletPnlResponse>> {
    const address = requireSolanaAddress(wallet, "Wallet");
    return this.request({
      operation: "wallet_pnl",
      endpoint: endpoints.walletPnl(address),
      path: { address },
      query: buildWalletPnlQuery(query),
    });
  }

  async getTokenPools(
    mint: string,
    query: TokenPoolsQuery = {},
  ): Promise<CapturedCall<TokenPoolsResponse>> {
    const address = requireSolanaAddress(mint, "Mint");
    return this.request({
      operation: "token_pools",
      endpoint: endpoints.tokenPools(address),
      path: { network: SOLANA_NETWORK_ID, token_address: address },
      query: buildTokenPoolsQuery(query),
    });
  }

  async getPoolLiquidityEvents(
    pool: string,
    query: LiquidityEventsQuery = {},
  ): Promise<CapturedCall<LiquidityEventsResponse>> {
    const address = requireSolanaAddress(pool, "Pool");
    return this.request({
      operation: "pool_liquidity_events",
      endpoint: endpoints.liquidityEvents(address),
      path: { network: SOLANA_NETWORK_ID, pool_address: address },
      query: buildLiquidityEventsQuery(query),
    });
  }

  private request<T>(spec: RequestSpec): Promise<CapturedCall<T>> {
    const key = cacheKey(spec);
    const cached = this.cache.get(key);
    if (cached) return Promise.resolve(this.asCacheHit(cached) as CapturedCall<T>);

    const pending = this.inflight.get(key);
    if (pending) return pending as Promise<CapturedCall<T>>;

    const promise = this.execute<T>(spec);
    this.inflight.set(key, promise as Promise<CapturedCall<unknown>>);
    promise.then(
      (result) => {
        this.inflight.delete(key);
        if (result.evidence.httpStatus >= 200 && result.evidence.httpStatus < 300) {
          this.cache.set(key, structuredClone(result));
        }
      },
      () => {
        this.inflight.delete(key);
      },
    );
    return promise;
  }

  private async execute<T>(spec: RequestSpec): Promise<CapturedCall<T>> {
    if (!this.apiKey) {
      throw new CoinGeckoError(
        "CoinGecko API key is not configured. Set COINGECKO_PRO_API_KEY on the server.",
        "MISSING_API_KEY",
        503,
      );
    }
    if (!this.limiter.tryAcquire()) {
      throw new CoinGeckoError(LOCAL_RATE_LIMIT_MESSAGE, "RATE_LIMITED", 429, undefined, "1");
    }

    const url = buildUrl(spec);
    const requestedAtMs = this.now();
    const requestedAt = new Date(requestedAtMs);
    let response: Response;
    try {
      response = await this.fetchImpl(url, {
        method: "GET",
        headers: {
          accept: "application/json",
          [COINGECKO_API_KEY_HEADER]: this.apiKey,
          "user-agent": "SEAL/0.1",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch {
      const evidence = this.record(spec, requestedAt, 0, "", requestedAtMs);
      throw new CoinGeckoError(
        "CoinGecko request could not be completed.",
        "NETWORK",
        502,
        evidence,
      );
    }

    const rawBody = await response.text();
    const evidence = this.record(spec, requestedAt, response.status, rawBody, requestedAtMs);
    if (!response.ok) {
      const classified = classifyUpstreamStatus(response.status);
      const retryAfter =
        response.status === 429 ? safeRetryAfter(response.headers.get("retry-after")) : undefined;
      throw new CoinGeckoError(
        classified.message,
        classified.code,
        classified.httpStatus,
        evidence,
        retryAfter,
      );
    }

    let data: T;
    try {
      data = (evidence.rawBody.trim() === "" ? null : JSON.parse(evidence.rawBody)) as T;
    } catch {
      throw new CoinGeckoError("CoinGecko returned a non-JSON body.", "UPSTREAM", 502, evidence);
    }
    return { evidence, data };
  }

  private record(
    spec: RequestSpec,
    requestedAt: Date,
    httpStatus: number,
    rawBody: string,
    startedAtMs: number,
  ): EvidenceCall {
    const servedAt = new Date(this.now());
    return captureResponse({
      operation: spec.operation,
      endpoint: spec.endpoint,
      path: spec.path,
      query: spec.query,
      requestedAt,
      servedAt,
      httpStatus,
      rawBody,
      durationMs: this.now() - startedAtMs,
      secrets: this.apiKey ? [this.apiKey] : [],
    });
  }

  private asCacheHit(entry: CapturedCall<unknown>): CapturedCall<unknown> {
    const evidence = structuredClone(entry.evidence);
    evidence.cacheHit = true;
    evidence.servedAt = new Date(this.now()).toISOString();
    evidence.durationMs = 0;
    return { evidence, data: structuredClone(entry.data) };
  }
}

function buildUrl(spec: RequestSpec): string {
  const url = new URL(`${COINGECKO_PRO_BASE_URL}${spec.endpoint}`);
  for (const key of Object.keys(spec.query).sort()) {
    if (key === "x_cg_pro_api_key" || key === COINGECKO_API_KEY_HEADER) continue;
    const value = spec.query[key];
    if (value !== undefined) url.searchParams.set(key, value);
  }
  return url.toString();
}

function cacheKey(spec: RequestSpec): string {
  return `${spec.operation} ${buildUrl(spec)}`;
}

function safeRetryAfter(value: string | null): string | undefined {
  if (value && /^\d{1,6}$/.test(value)) return value;
  return undefined;
}
