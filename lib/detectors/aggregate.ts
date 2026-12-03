import type { Finding, FindingStatus, SealBand, SealVerdict, Severity } from "@/lib/detectors/types";

const PENALTY: Record<Severity, number> = {
  critical: 40,
  high: 25,
  medium: 12,
  low: 5,
  info: 0,
};

const DISCLAIMER =
  "This score is SEAL's. It is not Coingecko's GT Score, and it is not financial advice. Only the authority and holder detectors are included. Wash-trade and liquidity detectors are not built yet. Insufficient data is not treated as a clear.";

export function aggregateSealVerdict(findings: Finding[]): SealVerdict {
  const findingCounts: Record<FindingStatus, number> = {
    flag: 0,
    clear: 0,
    insufficient_data: 0,
  };
  if (findings.length === 0) {
    return {
      label: "SEAL",
      score: null,
      band: "incomplete",
      headline: "SEAL verdict is incomplete. No detector findings were produced.",
      disclaimer: DISCLAIMER,
      coverage: "authority_and_holders",
      detectors: [],
      findingCounts,
    };
  }

  let score = 100;
  for (const finding of findings) {
    findingCounts[finding.status] += 1;
    if (finding.status === "flag") score -= PENALTY[finding.severity];
  }
  score = clampScore(score);
  const band = bandFor(score, findingCounts.insufficient_data > 0);
  return {
    label: "SEAL",
    score,
    band,
    headline: headlineFor(band, score),
    disclaimer: DISCLAIMER,
    coverage: "authority_and_holders",
    detectors: ["authority_coingecko", "holder_concentration"],
    findingCounts,
  };
}

function bandFor(score: number, incomplete: boolean): SealBand {
  if (incomplete) return "incomplete";
  if (score < 45) return "high_concern";
  if (score < 75) return "review";
  return "low_concern";
}

function headlineFor(band: SealBand, score: number): string {
  if (band === "incomplete") {
    return `SEAL verdict ${score}/100 counts the flags below, and stays provisional because at least one check had insufficient data.`;
  }
  if (band === "high_concern") return `SEAL verdict ${score}/100: high concern from the checks that ran.`;
  if (band === "review") return `SEAL verdict ${score}/100: review this snapshot before relying on it.`;
  return `SEAL verdict ${score}/100: the checks that ran stayed under SEAL's concern thresholds.`;
}

function clampScore(score: number): number {
  return Math.max(0, Math.min(100, score));
}
