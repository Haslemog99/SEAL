import { aggregateSealVerdict } from "@/lib/detectors/aggregate";
import { authorityDetector } from "@/lib/detectors/authority";
import { holderDetector } from "@/lib/detectors/holders";
import type { Detector, DetectorInput, Finding, SealVerdict } from "@/lib/detectors/types";

/** Detectors 3 (wash trades) and 4 (liquidity timeline) are intentionally absent. */
export const ACTIVE_DETECTORS: readonly Detector[] = [authorityDetector, holderDetector];

export type Analysis = {
  findings: Finding[];
  verdict: SealVerdict;
};

export function runActiveDetectors(input: DetectorInput): Analysis {
  const findings = ACTIVE_DETECTORS.flatMap((detector) => detector.detect(input));
  return { findings, verdict: aggregateSealVerdict(findings) };
}
