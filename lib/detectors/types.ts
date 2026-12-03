import type { EvidenceCall, EvidenceOperation } from "@/lib/evidence/types";

/** Detectors 3 and 4 will use these ids. They are not run in this milestone. */
export const DETECTOR_IDS = [
  "authority_coingecko",
  "holder_concentration",
  "wash_trade",
  "liquidity_timeline",
] as const;

export type DetectorId = (typeof DETECTOR_IDS)[number];

export const SEVERITIES = ["critical", "high", "medium", "low", "info"] as const;
export type Severity = (typeof SEVERITIES)[number];

/** `insufficient_data` is not a pass and not a fail. */
export const FINDING_STATUSES = ["flag", "clear", "insufficient_data"] as const;
export type FindingStatus = (typeof FINDING_STATUSES)[number];

/**
 * Points at one field in one stored CoinGecko body.
 * `jsonPointer` is RFC 6901. An empty pointer is the whole body.
 */
export type Citation = {
  captureId: string;
  operation: EvidenceOperation;
  endpoint: string;
  bodySha256: string;
  jsonPointer: string;
};

export type Finding = {
  id: string;
  detectorId: DetectorId;
  status: FindingStatus;
  severity: Severity;
  title: string;
  /** Plain English. GT Score wording must say the score is Coingecko's. */
  explanation: string;
  citations: Citation[];
  /** SEAL policy numbers that this finding applied. Shown in the output. */
  thresholds: Record<string, number>;
  observed: Record<string, string | number | null>;
};

export type DetectorInput = {
  mint: string;
  calls: EvidenceCall[];
};

export type Detector = {
  id: DetectorId;
  title: string;
  summary: string;
  detect(input: DetectorInput): Finding[];
};

export type SealBand = "incomplete" | "low_concern" | "review" | "high_concern";

/** SEAL's own rollup. Never a relabel of Coingecko's GT Score. */
export type SealVerdict = {
  label: "SEAL";
  score: number | null;
  band: SealBand;
  headline: string;
  disclaimer: string;
  /** This milestone only folds detectors 1 and 2. */
  coverage: "authority_and_holders";
  detectors: DetectorId[];
  findingCounts: Record<FindingStatus, number>;
};
