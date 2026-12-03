import { connection } from "next/server";

import { readServerConfig } from "@/lib/coingecko/config";
import { errorResponse } from "@/lib/http/handle";
import { json } from "@/lib/http/json";

export async function GET() {
  await connection();
  try {
    const config = readServerConfig();
    return json({
      ok: true,
      service: "seal",
      milestone: "capture",
      coingecko: {
        configured: Boolean(config.apiKey),
        network: config.network,
        apiHost: "pro-api.coingecko.com",
        rateLimitRpm: config.rateLimitRpm,
        cacheTtlMs: config.cacheTtlMs,
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
