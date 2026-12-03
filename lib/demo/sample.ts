import { buildSampleCalls } from "@/lib/demo/sample-calls";
import { previewTokenInfo } from "@/lib/demo/preview";
import { runActiveDetectors } from "@/lib/detectors/run";
import { buildEvidencePack } from "@/lib/evidence/capture";
import type { DemoCaptureResult } from "@/lib/demo/run-demo";

export const SAMPLE_NOTICE =
  "Sample fixture. These calls were not fetched from CoinGecko, and they are not a lookup of the mint you pasted.";

/** Recorded-shape bodies so the findings UI can be reviewed without an API key. */
export function buildSampleDemo(mint: string, observedAt = new Date()): DemoCaptureResult {
  const calls = buildSampleCalls();
  const info = calls.find((call) => call.operation === "token_info");
  let preview = null;
  if (info) {
    try {
      preview = previewTokenInfo(JSON.parse(info.rawBody) as unknown);
    } catch {
      preview = null;
    }
  }
  return {
    mint,
    observedAt: observedAt.toISOString(),
    configured: false,
    calls,
    pack: buildEvidencePack({ mint, observedAt, calls }),
    preview,
    errors: [],
    sample: true,
    notice: SAMPLE_NOTICE,
    analysis: runActiveDetectors({ mint, calls }),
  };
}
