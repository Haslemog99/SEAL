import type { EvidenceCall } from "@/lib/evidence/types";

export type CoinGeckoErrorCode =
  | "MISSING_API_KEY"
  | "UNAUTHORIZED"
  | "NOT_FOUND"
  | "RATE_LIMITED"
  | "BAD_REQUEST"
  | "UPSTREAM"
  | "NETWORK";

export class CoinGeckoError extends Error {
  readonly evidence?: EvidenceCall;

  constructor(
    message: string,
    readonly code: CoinGeckoErrorCode,
    readonly status: number,
    evidence?: EvidenceCall,
    readonly retryAfter?: string,
  ) {
    super(message);
    this.name = "CoinGeckoError";
    this.evidence = evidence;
  }
}

export function classifyUpstreamStatus(status: number): {
  code: CoinGeckoErrorCode;
  httpStatus: number;
  message: string;
} {
  if (status === 401) {
    return {
      code: "UNAUTHORIZED",
      httpStatus: 401,
      message: "CoinGecko rejected the API key (HTTP 401).",
    };
  }
  if (status === 404) {
    return {
      code: "NOT_FOUND",
      httpStatus: 404,
      message: "CoinGecko has no data for this address (HTTP 404).",
    };
  }
  if (status === 429) {
    return {
      code: "RATE_LIMITED",
      httpStatus: 429,
      message: "CoinGecko rate limit reached (HTTP 429).",
    };
  }
  if (status === 400) {
    return {
      code: "BAD_REQUEST",
      httpStatus: 400,
      message: "CoinGecko rejected the query (HTTP 400).",
    };
  }
  if (status >= 400 && status < 500) {
    return {
      code: "UPSTREAM",
      httpStatus: status,
      message: `CoinGecko rejected the request (HTTP ${status}).`,
    };
  }
  return {
    code: "UPSTREAM",
    httpStatus: 502,
    message: `CoinGecko request failed (HTTP ${status}).`,
  };
}
