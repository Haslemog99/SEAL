import { captureResponse } from "@/lib/evidence/capture";
import type { EvidenceCall, EvidenceOperation } from "@/lib/evidence/types";

const WHEN = new Date("2026-12-03T15:00:00.000Z");

export function evidenceCall(
  operation: EvidenceOperation,
  endpoint: string,
  body: unknown,
  status = 200,
): EvidenceCall {
  return captureResponse({
    operation,
    endpoint,
    path: { network: "solana" },
    query: {},
    requestedAt: WHEN,
    servedAt: WHEN,
    httpStatus: status,
    rawBody: JSON.stringify(body),
    durationMs: 5,
    id: `${operation}-${status}`,
  });
}

export function tokenInfoBody(overrides: Record<string, unknown> = {}) {
  return {
    data: {
      id: "solana_fixture",
      type: "token",
      attributes: {
        address: "FixtureMint11111111111111111111111111111111",
        name: "Fixture",
        symbol: "FIX",
        gt_score: 82,
        gt_score_details: { pool: 80, transaction: 75, creation: 90, info: 70, holders: 65 },
        mint_authority: "no",
        freeze_authority: "no",
        is_honeypot: false,
        developer_address: null,
        developer_holding_percentage: null,
        ...overrides,
      },
    },
  };
}

export function topHoldersBody(percentages: number[], addresses?: string[]) {
  return {
    data: {
      id: "solana_fixture_holders",
      type: "top_holder",
      attributes: {
        last_updated_at: "2026-12-01T00:00:00Z",
        holders: percentages.map((percentage, index) => ({
          rank: index + 1,
          address: addresses?.[index] ?? `holder-${index + 1}`,
          label: null,
          amount: "1000",
          percentage: percentage.toFixed(4),
          value: "10",
        })),
      },
    },
  };
}

export function holdersChartBody(points: Array<[string, number]>) {
  return {
    data: {
      id: "solana_fixture_chart",
      type: "holders_chart",
      attributes: {
        token_holders_list: points,
      },
    },
  };
}
