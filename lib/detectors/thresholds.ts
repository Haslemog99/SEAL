/**
 * SEAL policy thresholds. These are ours. They are not Coingecko fields
 * and they are not a relabel of GT Score.
 */
export const AUTHORITY_THRESHOLDS = {
  /** Coingecko GT Score at or below this is a high-severity flag. */
  coingeckoGtScoreHighMax: 40,
  /** Coingecko GT Score at or below this, and above the high max, is medium. */
  coingeckoGtScoreMediumMax: 60,
  /** One GT Score breakdown component at or below this is a medium flag. */
  coingeckoGtComponentMax: 40,
} as const;

export const HOLDER_THRESHOLDS = {
  /** Top 10 wallets' share of supply. At or above this is elevated. */
  top10ShareElevatedPct: 40,
  /** Top 10 share at or above this is severe. */
  top10ShareSeverePct: 70,
  /** One wallet at or above this share of supply is dominance. */
  singleHolderDominancePct: 20,
  /** One wallet at or above this share is severe dominance. */
  singleHolderSeverePct: 40,
  /** Developer holding at or above this share is elevated. */
  devHoldingElevatedPct: 10,
  /** Developer holding at or above this share is severe. */
  devHoldingSeverePct: 25,
  /** Adjacent holder-count increase of this fraction or more is a spike. 0.5 = 50%. */
  holderCountSpikeRatio: 0.5,
  /** A doubling or more between adjacent points is a severe spike. */
  holderCountSpikeSevereRatio: 1,
  /** Adjacent holder-count decrease of this fraction or more is a drop. */
  holderCountDropRatio: 0.3,
  /** A drop of half or more between adjacent points is severe. */
  holderCountDropSevereRatio: 0.5,
  /** Fewer chart points than this is insufficient data, not a clear chart. */
  minChartPoints: 3,
  /** CoinGecko caps Solana top_holders at 40. */
  solanaTopHoldersCap: 40,
} as const;

export const GT_COMPONENTS = ["pool", "transaction", "creation", "info", "holders"] as const;
export type GtComponent = (typeof GT_COMPONENTS)[number];
