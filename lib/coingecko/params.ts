import { InputError } from "@/lib/validation/input-error";

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_TRADE_WINDOW_MS = 30 * DAY_MS;
const FUTURE_SKEW_MS = 60_000;

export const TOP_TRADER_SORTS = [
  "realized_pnl_usd_desc",
  "unrealized_pnl_usd_desc",
  "total_buy_usd_desc",
  "total_sell_usd_desc",
  "token_balance_desc",
] as const;

export const WALLET_PNL_SORTS = [
  "realized_pnl_usd_desc",
  "unrealized_pnl_usd_desc",
  "total_buy_usd_desc",
  "total_sell_usd_desc",
] as const;

export const POOL_SORTS = [
  "h24_volume_usd_liquidity_desc",
  "h24_tx_count_desc",
  "h24_volume_usd_desc",
] as const;

export const POOL_INCLUDES = ["base_token", "quote_token", "dex"] as const;

export type TopHoldersQuery = {
  holders?: string;
  includePnlDetails?: boolean;
};

export type HoldersChartQuery = {
  days?: "7" | "30" | "max";
};

export type TradesRangeQuery = {
  from: string;
  to: string;
  tradeVolumeInUsdGreaterThan?: string;
  includeAnomalous?: boolean;
  cursor?: string;
  perPage?: string;
};

export type TopTradersQuery = {
  traders?: string;
  sort?: (typeof TOP_TRADER_SORTS)[number];
  includeAddressLabel?: boolean;
};

export type WalletPnlQuery = {
  sort?: (typeof WALLET_PNL_SORTS)[number];
  page?: string;
  perPage?: string;
};

export type TokenPoolsQuery = {
  page?: string;
  sort?: (typeof POOL_SORTS)[number];
  includeInactiveSource?: boolean;
  include?: string;
};

export type LiquidityEventsQuery = {
  kind?: "add" | "remove";
  volumeInUsdGreaterThan?: string;
  cursor?: string;
  perPage?: string;
};

export function buildTopHoldersQuery(query: TopHoldersQuery): Record<string, string> {
  const out: Record<string, string> = {};
  if (query.holders !== undefined) out.holders = parseHolders(query.holders);
  if (query.includePnlDetails !== undefined) {
    out.include_pnl_details = bool(query.includePnlDetails);
  }
  return out;
}

export function buildHoldersChartQuery(query: HoldersChartQuery): Record<string, string> {
  if (query.days === undefined) return {};
  if (query.days !== "7" && query.days !== "30" && query.days !== "max") {
    throw new InputError("days must be 7, 30, or max.");
  }
  return { days: query.days };
}

export function buildTradesRangeQuery(query: TradesRangeQuery, now: Date): Record<string, string> {
  const from = parseTimeBound(query.from, "from");
  const to = parseTimeBound(query.to, "to");
  if (from.ms > to.ms) throw new InputError("from must be earlier than or equal to to.");
  if (to.ms - from.ms > MAX_TRADE_WINDOW_MS) {
    throw new InputError("The trades window cannot exceed 30 days.");
  }
  if (from.ms > now.getTime() + FUTURE_SKEW_MS || to.ms > now.getTime() + FUTURE_SKEW_MS) {
    throw new InputError("from and to cannot be in the future.");
  }

  const out: Record<string, string> = { from: from.sent, to: to.sent };
  if (query.tradeVolumeInUsdGreaterThan !== undefined) {
    out.trade_volume_in_usd_greater_than = parseNonNegativeNumber(
      query.tradeVolumeInUsdGreaterThan,
      "trade_volume_in_usd_greater_than",
    );
  }
  if (query.includeAnomalous !== undefined) out.include_anomalous = bool(query.includeAnomalous);
  if (query.cursor !== undefined) out.cursor = parseCursor(query.cursor);
  if (query.perPage !== undefined) out.per_page = parsePerPage(query.perPage, 300);
  return out;
}

export function buildTopTradersQuery(query: TopTradersQuery): Record<string, string> {
  const out: Record<string, string> = {};
  if (query.traders !== undefined) out.traders = parseCount(query.traders, 50, "traders");
  if (query.sort !== undefined) out.sort = oneOf(query.sort, TOP_TRADER_SORTS, "sort");
  if (query.includeAddressLabel !== undefined) {
    out.include_address_label = bool(query.includeAddressLabel);
  }
  return out;
}

export function buildWalletPnlQuery(query: WalletPnlQuery): Record<string, string> {
  const out: Record<string, string> = { networks: "solana" };
  if (query.sort !== undefined) out.sort = oneOf(query.sort, WALLET_PNL_SORTS, "sort");
  if (query.page !== undefined) out.page = parsePage(query.page);
  if (query.perPage !== undefined) out.per_page = parsePerPage(query.perPage, 300);
  return out;
}

export function buildTokenPoolsQuery(query: TokenPoolsQuery): Record<string, string> {
  const out: Record<string, string> = {};
  if (query.page !== undefined) out.page = parsePage(query.page);
  if (query.sort !== undefined) out.sort = oneOf(query.sort, POOL_SORTS, "sort");
  if (query.includeInactiveSource !== undefined) {
    out.include_inactive_source = bool(query.includeInactiveSource);
  }
  if (query.include !== undefined) out.include = parsePoolInclude(query.include);
  return out;
}

export function buildLiquidityEventsQuery(query: LiquidityEventsQuery): Record<string, string> {
  const out: Record<string, string> = {};
  if (query.kind !== undefined) {
    if (query.kind !== "add" && query.kind !== "remove") {
      throw new InputError("kind must be add or remove.");
    }
    out.kind = query.kind;
  }
  if (query.volumeInUsdGreaterThan !== undefined) {
    out.volume_in_usd_greater_than = parsePositiveNumber(
      query.volumeInUsdGreaterThan,
      "volume_in_usd_greater_than",
    );
  }
  if (query.cursor !== undefined) out.cursor = parseCursor(query.cursor);
  if (query.perPage !== undefined) out.per_page = parsePerPage(query.perPage, 50);
  return out;
}

export function topHoldersQueryFromSearch(search: URLSearchParams): TopHoldersQuery {
  return {
    holders: optional(search, "holders"),
    includePnlDetails: optionalBoolean(search, "include_pnl_details"),
  };
}

export function holdersChartQueryFromSearch(search: URLSearchParams): HoldersChartQuery {
  const days = optional(search, "days");
  if (days === undefined) return {};
  if (days !== "7" && days !== "30" && days !== "max") {
    throw new InputError("days must be 7, 30, or max.");
  }
  return { days };
}

export function tradesRangeQueryFromSearch(search: URLSearchParams): TradesRangeQuery {
  const from = search.get("from");
  const to = search.get("to");
  if (!from || !to) throw new InputError("from and to are required.");
  return {
    from,
    to,
    tradeVolumeInUsdGreaterThan: optional(search, "trade_volume_in_usd_greater_than"),
    includeAnomalous: optionalBoolean(search, "include_anomalous"),
    cursor: optional(search, "cursor"),
    perPage: optional(search, "per_page"),
  };
}

export function topTradersQueryFromSearch(search: URLSearchParams): TopTradersQuery {
  const sort = optional(search, "sort");
  return {
    traders: optional(search, "traders"),
    sort: sort === undefined ? undefined : oneOf(sort, TOP_TRADER_SORTS, "sort"),
    includeAddressLabel: optionalBoolean(search, "include_address_label"),
  };
}

export function walletPnlQueryFromSearch(search: URLSearchParams): WalletPnlQuery {
  const networks = optional(search, "networks");
  if (networks !== undefined && networks !== "solana") {
    throw new InputError("SEAL only queries wallet PnL on Solana.");
  }
  const sort = optional(search, "sort");
  return {
    sort: sort === undefined ? undefined : oneOf(sort, WALLET_PNL_SORTS, "sort"),
    page: optional(search, "page"),
    perPage: optional(search, "per_page"),
  };
}

export function tokenPoolsQueryFromSearch(search: URLSearchParams): TokenPoolsQuery {
  const sort = optional(search, "sort");
  return {
    page: optional(search, "page"),
    sort: sort === undefined ? undefined : oneOf(sort, POOL_SORTS, "sort"),
    includeInactiveSource: optionalBoolean(search, "include_inactive_source"),
    include: optional(search, "include"),
  };
}

export function liquidityEventsQueryFromSearch(search: URLSearchParams): LiquidityEventsQuery {
  const kind = optional(search, "kind");
  if (kind !== undefined && kind !== "add" && kind !== "remove") {
    throw new InputError("kind must be add or remove.");
  }
  return {
    kind,
    volumeInUsdGreaterThan: optional(search, "volume_in_usd_greater_than"),
    cursor: optional(search, "cursor"),
    perPage: optional(search, "per_page"),
  };
}

function parseHolders(value: string): string {
  return parseCount(value, 40, "holders");
}

function parseCount(value: string, max: number, label: string): string {
  if (value === "max") return "max";
  if (!/^[1-9]\d*$/.test(value)) {
    throw new InputError(`${label} must be an integer from 1 to ${max}, or max.`);
  }
  const count = Number(value);
  if (count > max) throw new InputError(`${label} cannot exceed ${max} on Solana.`);
  return String(count);
}

function parsePage(value: string): string {
  if (!/^[1-9]\d*$/.test(value)) throw new InputError("page must be a positive integer.");
  if (Number(value) > 50) throw new InputError("page cannot exceed 50.");
  return String(Number(value));
}

function parsePerPage(value: string, max: number): string {
  if (!/^[1-9]\d*$/.test(value)) throw new InputError("per_page must be a positive integer.");
  const count = Number(value);
  if (count > max) throw new InputError(`per_page cannot exceed ${max}.`);
  return String(count);
}

function parseCursor(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > 2048 || /[\r\n]/.test(trimmed)) {
    throw new InputError("cursor is invalid.");
  }
  return trimmed;
}

function parseNonNegativeNumber(value: string, label: string): string {
  if (!/^\d+(\.\d+)?$/.test(value)) throw new InputError(`${label} must be a number.`);
  return value;
}

function parsePositiveNumber(value: string, label: string): string {
  if (!/^\d+(\.\d+)?$/.test(value) || Number(value) <= 0) {
    throw new InputError(`${label} must be a positive number.`);
  }
  return value;
}

function parsePoolInclude(value: string): string {
  const parts = value.split(",").map((part) => part.trim()).filter(Boolean);
  if (parts.length === 0) throw new InputError("include must list base_token, quote_token, or dex.");
  for (const part of parts) oneOf(part, POOL_INCLUDES, "include");
  return parts.join(",");
}

function parseTimeBound(value: string, label: string): { ms: number; sent: string } {
  const trimmed = value.trim();
  if (/^\d{13}$/.test(trimmed)) {
    const ms = Number(trimmed);
    return { ms, sent: String(Math.floor(ms / 1000)) };
  }
  if (/^\d{10}$/.test(trimmed)) {
    const ms = Number(trimmed) * 1000;
    return { ms, sent: trimmed };
  }

  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  const withMinute = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(trimmed);
  const match = dateOnly ?? withMinute;
  if (!match) {
    throw new InputError(`${label} must be YYYY-MM-DD, YYYY-MM-DDTHH:MM, or a UNIX timestamp.`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = withMinute ? Number(match[4]) : 0;
  const minute = withMinute ? Number(match[5]) : 0;
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) {
    throw new InputError(`${label} is not a valid timestamp.`);
  }
  const ms = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  const check = new Date(ms);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new InputError(`${label} is not a valid timestamp.`);
  }
  return { ms, sent: trimmed };
}

function optional(search: URLSearchParams, key: string): string | undefined {
  const value = search.get(key);
  if (value === null || value === "") return undefined;
  return value;
}

function optionalBoolean(search: URLSearchParams, key: string): boolean | undefined {
  const value = optional(search, key);
  if (value === undefined) return undefined;
  if (value !== "true" && value !== "false") {
    throw new InputError(`${key} must be true or false.`);
  }
  return value === "true";
}

function bool(value: boolean): string {
  return value ? "true" : "false";
}

function oneOf<T extends string>(value: string, allowed: readonly T[], label: string): T {
  if ((allowed as readonly string[]).includes(value)) return value as T;
  throw new InputError(`${label} must be one of: ${allowed.join(", ")}.`);
}
