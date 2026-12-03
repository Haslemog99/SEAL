export type TokenInfoPreview = {
  name: string | null;
  symbol: string | null;
  /** CoinGecko's GeckoTerminal score. Never a SEAL score. */
  coingeckoGtScore: number | null;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  honeypot: boolean | "unknown" | null;
};

export function previewTokenInfo(data: unknown): TokenInfoPreview {
  const attributes = readAttributes(data);
  return {
    name: readString(attributes, "name"),
    symbol: readString(attributes, "symbol"),
    coingeckoGtScore: readNumber(attributes, "gt_score"),
    mintAuthority: readStringOrNull(attributes, "mint_authority"),
    freezeAuthority: readStringOrNull(attributes, "freeze_authority"),
    honeypot: readHoneypot(attributes),
  };
}

function readAttributes(data: unknown): Record<string, unknown> | undefined {
  if (!data || typeof data !== "object") return undefined;
  const record = data as Record<string, unknown>;
  const inner = record.data;
  if (!inner || typeof inner !== "object") return undefined;
  const attributes = (inner as Record<string, unknown>).attributes;
  if (!attributes || typeof attributes !== "object") return undefined;
  return attributes as Record<string, unknown>;
}

function readString(source: Record<string, unknown> | undefined, key: string): string | null {
  const value = source?.[key];
  return typeof value === "string" ? value : null;
}

function readStringOrNull(source: Record<string, unknown> | undefined, key: string): string | null {
  const value = source?.[key];
  if (value === null) return null;
  return typeof value === "string" ? value : null;
}

function readNumber(source: Record<string, unknown> | undefined, key: string): number | null {
  const value = source?.[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function readHoneypot(source: Record<string, unknown> | undefined): boolean | "unknown" | null {
  const value = source?.is_honeypot;
  if (typeof value === "boolean" || value === "unknown") return value;
  return null;
}
