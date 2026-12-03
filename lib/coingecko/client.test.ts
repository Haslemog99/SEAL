import { describe, expect, it } from "vitest";

import { CoinGeckoClient } from "@/lib/coingecko/client";
import { COINGECKO_API_KEY_HEADER, COINGECKO_PRO_BASE_URL } from "@/lib/coingecko/constants";
import { endpoints } from "@/lib/coingecko/endpoints";
import { CoinGeckoError } from "@/lib/coingecko/errors";
import { buildTradesRangeQuery } from "@/lib/coingecko/params";
import { verifyEvidencePack } from "@/lib/evidence/capture";
import { sha256Hex } from "@/lib/evidence/hash";
import { runDemoCapture } from "@/lib/demo/run-demo";
import { InputError } from "@/lib/validation/input-error";

const KEY = "test-coingecko-key-value";
const MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const WALLET = "So11111111111111111111111111111111111111112";
const POOL = "Dfh5DzRgSvvCFDoYc2ciTkMrbDfRKybA4SoFbPmApump";

const TOKEN_INFO = {
  data: {
    id: "solana_fixture",
    type: "token",
    attributes: {
      address: MINT,
      name: "Fixture",
      symbol: "FIX",
      gt_score: 12.5,
      gt_score_details: { pool: 1, transaction: 2, creation: 3, info: 4, holders: 5 },
      mint_authority: "no",
      freeze_authority: "no",
      is_honeypot: "unknown",
    },
  },
};

type FetchCall = { url: string; init?: RequestInit };

function mockFetch(handler: (url: string, init?: RequestInit) => Response) {
  const calls: FetchCall[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = String(input);
    calls.push({ url, init });
    return handler(url, init);
  };
  return { fetchImpl, calls };
}

function jsonResponse(status: number, body: unknown, headers?: HeadersInit) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

function clientWith(fetchImpl: typeof fetch, extra: { now?: () => number; rateLimitRpm?: number; cacheTtlMs?: number } = {}) {
  return new CoinGeckoClient({
    apiKey: KEY,
    fetchImpl,
    now: extra.now ?? (() => Date.parse("2026-12-03T15:00:00.000Z")),
    rateLimitRpm: extra.rateLimitRpm ?? 100,
    cacheTtlMs: extra.cacheTtlMs ?? 0,
  });
}

describe("coingecko endpoints", () => {
  it("matches the documented onchain paths", () => {
    expect(endpoints.tokenInfo(MINT)).toBe(`/onchain/networks/solana/tokens/${MINT}/info`);
    expect(endpoints.topHolders(MINT)).toBe(`/onchain/networks/solana/tokens/${MINT}/top_holders`);
    expect(endpoints.holdersChart(MINT)).toBe(`/onchain/networks/solana/tokens/${MINT}/holders_chart`);
    expect(endpoints.tradesRange(MINT)).toBe(`/onchain/networks/solana/tokens/${MINT}/trades/range`);
    expect(endpoints.topTraders(MINT)).toBe(`/onchain/networks/solana/tokens/${MINT}/top_traders`);
    expect(endpoints.tokenPools(MINT)).toBe(`/onchain/networks/solana/tokens/${MINT}/pools`);
    expect(endpoints.walletPnl(WALLET)).toBe(`/onchain/wallets/${WALLET}/pnl`);
    expect(endpoints.liquidityEvents(POOL)).toBe(
      `/onchain/networks/solana/pools/${POOL}/liquidity_events`,
    );
  });
});

describe("coingecko client", () => {
  it("sends the key as a header and records the raw body hash", async () => {
    const body = JSON.stringify(TOKEN_INFO);
    const { fetchImpl, calls } = mockFetch(() => jsonResponse(200, TOKEN_INFO));
    const client = clientWith(fetchImpl);
    const result = await client.getTokenInfo(MINT);

    expect(calls).toHaveLength(1);
    const request = calls[0];
    expect(request?.url.startsWith(`${COINGECKO_PRO_BASE_URL}/onchain/networks/solana/tokens/`)).toBe(
      true,
    );
    expect(request?.url).not.toContain(KEY);
    const headers = new Headers(request?.init?.headers);
    expect(headers.get(COINGECKO_API_KEY_HEADER)).toBe(KEY);
    expect(result.evidence.httpStatus).toBe(200);
    expect(result.evidence.endpoint).toBe(endpoints.tokenInfo(MINT));
    expect(result.evidence.params.path).toEqual({ address: MINT, network: "solana" });
    expect(result.evidence.rawBody).toBe(body);
    expect(result.evidence.bodySha256).toBe(sha256Hex(body));
    expect(result.evidence.redacted).toBe(false);
    expect(JSON.stringify(result)).not.toContain(KEY);
    expect(result.data).toEqual(TOKEN_INFO);
  });

  it("does not call upstream when the key is missing or the mint is invalid", async () => {
    const { fetchImpl, calls } = mockFetch(() => jsonResponse(200, TOKEN_INFO));
    const unconfigured = new CoinGeckoClient({ fetchImpl, apiKey: "  " });
    await expect(unconfigured.getTokenInfo(MINT)).rejects.toMatchObject({
      code: "MISSING_API_KEY",
      status: 503,
    });
    const client = clientWith(fetchImpl);
    await expect(client.getTokenInfo("not-a-mint")).rejects.toBeInstanceOf(InputError);
    await expect(client.getTopHolders(MINT, { holders: "41" })).rejects.toBeInstanceOf(InputError);
    expect(calls).toHaveLength(0);
  });

  it("maps 401, 404, and 429 without dropping the captured body", async () => {
    const cases = [
      { status: 401, code: "UNAUTHORIZED" },
      { status: 404, code: "NOT_FOUND" },
      { status: 429, code: "RATE_LIMITED" },
    ] as const;
    for (const item of cases) {
      const { fetchImpl } = mockFetch(
        () =>
          new Response(`{"status":${item.status}}`, {
            status: item.status,
            headers: item.status === 429 ? { "retry-after": "2" } : undefined,
          }),
      );
      const client = clientWith(fetchImpl);
      try {
        await client.getTokenInfo(MINT);
        throw new Error("expected rejection");
      } catch (error) {
        expect(error).toBeInstanceOf(CoinGeckoError);
        const known = error as CoinGeckoError;
        expect(known.code).toBe(item.code);
        expect(known.evidence?.httpStatus).toBe(item.status);
        expect(known.evidence?.rawBody).toBe(`{"status":${item.status}}`);
        expect(known.evidence?.bodySha256).toBe(sha256Hex(known.evidence?.rawBody ?? ""));
        expect(JSON.stringify(known.evidence)).not.toContain(KEY);
        if (item.status === 429) expect(known.retryAfter).toBe("2");
      }
    }
  });

  it("reuses a cached body without a second fetch", async () => {
    let clock = Date.parse("2026-12-03T15:00:00.000Z");
    const { fetchImpl, calls } = mockFetch(() => jsonResponse(200, TOKEN_INFO));
    const client = clientWith(fetchImpl, { now: () => clock, cacheTtlMs: 30_000 });
    const first = await client.getTokenInfo(MINT);
    clock += 1_000;
    const second = await client.getTokenInfo(MINT);
    expect(calls).toHaveLength(1);
    expect(first.evidence.cacheHit).toBe(false);
    expect(second.evidence.cacheHit).toBe(true);
    expect(second.evidence.bodySha256).toBe(first.evidence.bodySha256);
    expect(second.evidence.id).toBe(first.evidence.id);
    expect(second.evidence.requestedAt).toBe(first.evidence.requestedAt);
  });

  it("stops at the local rate limit before calling CoinGecko", async () => {
    const { fetchImpl, calls } = mockFetch(() => jsonResponse(200, { data: {} }));
    const client = clientWith(fetchImpl, { rateLimitRpm: 1 });
    await client.getTokenInfo(MINT);
    await expect(client.getTokenPools(MINT)).rejects.toMatchObject({ code: "RATE_LIMITED", status: 429 });
    expect(calls).toHaveLength(1);
  });

  it("rejects a trades window longer than 30 days", () => {
    expect(() =>
      buildTradesRangeQuery(
        { from: "2026-01-01", to: "2026-02-15" },
        new Date("2026-03-01T00:00:00.000Z"),
      ),
    ).toThrow(InputError);
    const query = buildTradesRangeQuery(
      { from: "2026-09-01", to: "2026-09-08" },
      new Date("2026-10-01T00:00:00.000Z"),
    );
    expect(query).toEqual({ from: "2026-09-01", to: "2026-09-08" });
  });

  it("asks for wallet PnL with networks=solana and strips a leaked key from the body", async () => {
    const leaked = `{"echo":"${KEY}"}`;
    const { fetchImpl, calls } = mockFetch(() => new Response(leaked, { status: 200 }));
    const client = clientWith(fetchImpl);
    const result = await client.getWalletPnl(WALLET);
    expect(calls[0]?.url).toContain("networks=solana");
    expect(calls[0]?.url).not.toContain(KEY);
    expect(result.evidence.redacted).toBe(true);
    expect(result.evidence.rawBody).toBe('{"echo":"[redacted]"}');
    expect(JSON.stringify(result)).not.toContain(KEY);
  });
});

describe("demo capture", () => {
  it("returns an empty capture when no key is configured", async () => {
    const { fetchImpl, calls } = mockFetch(() => jsonResponse(200, TOKEN_INFO));
    const client = new CoinGeckoClient({ fetchImpl });
    const result = await runDemoCapture(client, MINT, new Date("2026-12-03T15:00:00.000Z"));
    expect(result.configured).toBe(false);
    expect(result.calls).toEqual([]);
    expect(result.pack).toBeNull();
    expect(result.errors[0]?.code).toBe("MISSING_API_KEY");
    expect(result.analysis).toBeNull();
    expect(calls).toHaveLength(0);
  });

  it("captures the four mint-only calls and a verifiable pack", async () => {
    const { fetchImpl, calls } = mockFetch((url) => {
      if (url.includes("/info")) return jsonResponse(200, TOKEN_INFO);
      return jsonResponse(200, { data: [] });
    });
    const client = clientWith(fetchImpl, { rateLimitRpm: 20 });
    const result = await runDemoCapture(client, ` ${MINT} `);
    expect(result.configured).toBe(true);
    expect(result.calls.map((call) => call.operation)).toEqual([
      "token_info",
      "top_holders",
      "holders_chart",
      "token_pools",
    ]);
    expect(result.preview?.coingeckoGtScore).toBe(12.5);
    expect(result.preview?.mintAuthority).toBe("no");
    expect(result.sample).toBe(false);
    expect(result.analysis?.verdict.label).toBe("SEAL");
    expect(result.analysis?.findings.find((finding) => finding.id === "authority.gt_score")).toMatchObject({
      status: "flag",
      severity: "high",
    });
    expect(calls.find((call) => call.url.includes("/top_holders"))?.url).toContain("holders=40");
    expect(calls.find((call) => call.url.includes("/holders_chart"))?.url).toContain("days=30");
    expect(result.pack && verifyEvidencePack(result.pack)).toEqual({ ok: true });
    const prefix = new URL(COINGECKO_PRO_BASE_URL).pathname;
    expect(calls.map((call) => new URL(call.url).pathname).sort()).toEqual(
      [
        endpoints.tokenInfo(MINT),
        endpoints.topHolders(MINT),
        endpoints.holdersChart(MINT),
        endpoints.tokenPools(MINT),
      ]
        .map((path) => `${prefix}${path}`)
        .sort(),
    );
    expect(JSON.stringify(result)).not.toContain(KEY);
  });
});
