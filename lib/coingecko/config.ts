import {
  COINGECKO_PRO_BASE_URL,
  DEFAULT_CACHE_TTL_MS,
  DEFAULT_RATE_LIMIT_RPM,
  MAX_CACHE_TTL_MS,
  MAX_RATE_LIMIT_RPM,
  SOLANA_NETWORK_ID,
} from "@/lib/coingecko/constants";

export class ConfigError extends Error {
  readonly code = "INVALID_CONFIG" as const;

  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

export type ServerConfig = {
  apiKey?: string;
  baseUrl: string;
  network: typeof SOLANA_NETWORK_ID;
  rateLimitRpm: number;
  cacheTtlMs: number;
};

export function readServerConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const apiKey = env.COINGECKO_PRO_API_KEY?.trim() ?? "";
  return {
    apiKey: apiKey.length > 0 ? apiKey : undefined,
    baseUrl: COINGECKO_PRO_BASE_URL,
    network: SOLANA_NETWORK_ID,
    rateLimitRpm: readBoundedInt(
      env.COINGECKO_RATE_LIMIT_RPM,
      DEFAULT_RATE_LIMIT_RPM,
      1,
      MAX_RATE_LIMIT_RPM,
      "COINGECKO_RATE_LIMIT_RPM",
    ),
    cacheTtlMs: readBoundedInt(
      env.COINGECKO_CACHE_TTL_MS,
      DEFAULT_CACHE_TTL_MS,
      0,
      MAX_CACHE_TTL_MS,
      "COINGECKO_CACHE_TTL_MS",
    ),
  };
}

function readBoundedInt(
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number,
  name: string,
): number {
  if (raw === undefined || raw.trim() === "") return fallback;
  if (!/^\d+$/.test(raw.trim())) {
    throw new ConfigError(`${name} must be an integer.`);
  }
  const value = Number(raw.trim());
  if (value < min || value > max) {
    throw new ConfigError(`${name} must be between ${min} and ${max}.`);
  }
  return value;
}
