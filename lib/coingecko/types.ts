/**
 * Response shapes the later detectors will read. Fields follow the CoinGecko
 * onchain docs. Unknown extra fields are expected; parsers should tolerate them.
 * `gt_score` is CoinGecko's GeckoTerminal score, not a SEAL score.
 */

export type GtScoreDetails = {
  pool?: number;
  transaction?: number;
  creation?: number;
  info?: number;
  holders?: number;
};

export type TokenInfoResponse = {
  data?: {
    id?: string;
    type?: string;
    attributes?: {
      address?: string;
      name?: string;
      symbol?: string;
      decimals?: number;
      gt_score?: number;
      gt_score_details?: GtScoreDetails;
      gt_verified?: boolean;
      mint_authority?: string | null;
      freeze_authority?: string | null;
      is_honeypot?: boolean | "unknown";
      developer_address?: string | null;
      developer_holding_percentage?: string | null;
      holders?: {
        count?: number;
        distribution_percentage?: Record<string, string>;
        last_updated?: string;
      };
    };
  };
};

export type TopHoldersResponse = {
  data?: {
    id?: string;
    type?: string;
    attributes?: {
      last_updated_at?: string;
      holders?: Array<{
        rank?: number;
        address?: string;
        label?: string | null;
        amount?: string;
        percentage?: string;
        value?: string;
      }>;
    };
  };
};

export type HoldersChartResponse = {
  data?: {
    id?: string;
    type?: string;
    attributes?: {
      token_holders_list?: Array<[string | number, string | number]>;
    };
  };
};

export type TradesRangeResponse = {
  data?: Array<{
    id?: string;
    type?: string;
    attributes?: {
      pool_address?: string;
      tx_hash?: string;
      tx_from_address?: string;
      block_timestamp?: string;
      kind?: string;
      volume_in_usd?: string;
      is_anomalous?: boolean;
    };
  }>;
  meta?: { next_cursor?: string | null };
};

export type TopTradersResponse = {
  data?: {
    id?: string;
    type?: string;
    attributes?: {
      traders?: Array<{
        address?: string;
        realized_pnl_usd?: string;
        unrealized_pnl_usd?: string | null;
        total_buy_count?: number;
        total_sell_count?: number;
        total_buy_usd?: string;
        total_sell_usd?: string;
      }>;
    };
  };
};

export type WalletPnlResponse = {
  data?: {
    id?: string;
    type?: string;
    attributes?: {
      wallet_address?: string;
      total_realized_pnl_usd?: string;
      total_unrealized_pnl_usd?: string;
      token_stats?: Array<{
        network?: string;
        address?: string;
        symbol?: string;
        realized_pnl_usd?: string;
        total_buy_count?: number;
        total_sell_count?: number;
      }>;
    };
  };
};

export type TokenPoolsResponse = {
  data?: Array<{
    id?: string;
    type?: string;
    attributes?: {
      address?: string;
      name?: string;
      reserve_in_usd?: string;
      pool_created_at?: string;
    };
  }>;
};

export type LiquidityEventsResponse = {
  data?: Array<{
    id?: string;
    type?: string;
    attributes?: {
      kind?: "add" | "remove" | string;
      volume_in_usd?: string;
      block_timestamp?: string;
      base_token_amount?: string;
      quote_token_amount?: string;
    };
  }>;
  meta?: { next_cursor?: string | null };
};
