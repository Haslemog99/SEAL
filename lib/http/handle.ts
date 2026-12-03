import { connection } from "next/server";

import { CoinGeckoError } from "@/lib/coingecko/errors";
import { ConfigError } from "@/lib/coingecko/config";
import type { CapturedCall } from "@/lib/coingecko/client";
import { json } from "@/lib/http/json";
import { allowVisitor } from "@/lib/http/visitor-limit";
import { InputError } from "@/lib/validation/input-error";

export async function handle(
  request: Request,
  work: () => Promise<CapturedCall<unknown>>,
): Promise<Response> {
  const blocked = await guard(request);
  if (blocked) return blocked;
  try {
    const result = await work();
    return json({ evidence: result.evidence, data: result.data });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function guard(request: Request): Promise<Response | null> {
  await connection();
  if (!allowVisitor(request)) {
    return json(
      {
        error: {
          code: "RATE_LIMITED",
          message: "Too many SEAL requests from this client. Retry shortly.",
        },
      },
      429,
      "60",
    );
  }
  return null;
}

export function errorResponse(error: unknown): Response {
  if (error instanceof InputError) {
    return json({ error: { code: error.code, message: error.message } }, 400);
  }
  if (error instanceof ConfigError) {
    return json(
      { error: { code: error.code, message: "Server configuration is invalid." } },
      500,
    );
  }
  if (error instanceof CoinGeckoError) {
    return json(
      {
        error: { code: error.code, message: error.message },
        evidence: error.evidence ?? null,
      },
      error.status,
      error.retryAfter,
    );
  }
  return json({ error: { code: "INTERNAL", message: "Unexpected server error." } }, 500);
}
