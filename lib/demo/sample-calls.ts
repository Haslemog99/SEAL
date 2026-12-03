import { evidenceCall, holdersChartBody, tokenInfoBody, topHoldersBody } from "@/lib/detectors/fixtures";
import type { EvidenceCall } from "@/lib/evidence/types";

const DEV = "DevWalletFixture111";

/** A mixed snapshot: some flags, one clear authority, and an unknown honeypot. */
export function buildSampleCalls(): EvidenceCall[] {
  return [
    evidenceCall(
      "token_info",
      "/onchain/networks/solana/tokens/sample/info",
      tokenInfoBody({
        name: "Sample",
        symbol: "SAMP",
        gt_score: 55,
        gt_score_details: { pool: 30, transaction: 70, creation: 80, info: 75, holders: 60 },
        mint_authority: "no",
        freeze_authority: "FreezeAuthFixture111",
        is_honeypot: "unknown",
        developer_address: DEV,
        developer_holding_percentage: "22",
      }),
    ),
    evidenceCall(
      "top_holders",
      "/onchain/networks/solana/tokens/sample/top_holders",
      topHoldersBody([22, 8, 6, 5, 4, 3, 2, 2, 1, 1], [DEV, "h2", "h3", "h4", "h5", "h6", "h7", "h8", "h9", "h10"]),
    ),
    evidenceCall(
      "holders_chart",
      "/onchain/networks/solana/tokens/sample/holders_chart",
      holdersChartBody([
        ["2026-11-01T00:00:00Z", 100],
        ["2026-11-15T00:00:00Z", 110],
        ["2026-12-01T00:00:00Z", 180],
      ]),
    ),
  ];
}
