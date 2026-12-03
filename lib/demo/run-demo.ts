import { CoinGeckoError } from "@/lib/coingecko/errors";
import type { CoinGeckoClient } from "@/lib/coingecko/client";
import { previewTokenInfo, type TokenInfoPreview } from "@/lib/demo/preview";
import { runActiveDetectors, type Analysis } from "@/lib/detectors/run";
import { buildEvidencePack } from "@/lib/evidence/capture";
import type { EvidenceCall, EvidenceOperation, EvidencePack } from "@/lib/evidence/types";
import { requireSolanaAddress } from "@/lib/validation/input-error";

export type DemoError = {
  operation: EvidenceOperation;
  code: string;
  message: string;
};

export type DemoCaptureResult = {
  mint: string;
  observedAt: string;
  configured: boolean;
  calls: EvidenceCall[];
  pack: EvidencePack | null;
  preview: TokenInfoPreview | null;
  errors: DemoError[];
  sample: boolean;
  notice: string | null;
  analysis: Analysis | null;
};

const MISSING_KEY_MESSAGE =
  "CoinGecko API key is not configured. Set COINGECKO_PRO_API_KEY on the server. No upstream call was made.";

export async function runDemoCapture(
  client: CoinGeckoClient,
  mint: string,
  observedAt = new Date(),
): Promise<DemoCaptureResult> {
  const address = requireSolanaAddress(mint, "Mint");
  if (!client.hasApiKey()) {
    return {
      mint: address,
      observedAt: observedAt.toISOString(),
      configured: false,
      calls: [],
      pack: null,
      preview: null,
      errors: [{ operation: "token_info", code: "MISSING_API_KEY", message: MISSING_KEY_MESSAGE }],
      sample: false,
      notice: null,
      analysis: null,
    };
  }

  const tasks: Array<{
    operation: EvidenceOperation;
    run: () => Promise<{ evidence: EvidenceCall; data: unknown }>;
  }> = [
    { operation: "token_info", run: () => client.getTokenInfo(address) },
    { operation: "top_holders", run: () => client.getTopHolders(address, { holders: "40" }) },
    { operation: "holders_chart", run: () => client.getHoldersChart(address, { days: "30" }) },
    { operation: "token_pools", run: () => client.getTokenPools(address, { page: "1" }) },
  ];

  const settled = await Promise.allSettled(tasks.map((task) => task.run()));
  const calls: EvidenceCall[] = [];
  const errors: DemoError[] = [];
  let preview: TokenInfoPreview | null = null;

  settled.forEach((outcome, index) => {
    const operation = tasks[index]?.operation ?? "token_info";
    if (outcome.status === "fulfilled") {
      calls.push(outcome.value.evidence);
      if (operation === "token_info") preview = previewTokenInfo(outcome.value.data);
      return;
    }
    const reason = outcome.reason;
    if (reason instanceof CoinGeckoError) {
      if (reason.evidence) calls.push(reason.evidence);
      errors.push({ operation, code: reason.code, message: reason.message });
      return;
    }
    errors.push({ operation, code: "INTERNAL", message: "Unexpected server error." });
  });

  return {
    mint: address,
    observedAt: observedAt.toISOString(),
    configured: true,
    calls,
    pack: calls.length > 0 ? buildEvidencePack({ mint: address, observedAt, calls }) : null,
    preview,
    errors,
    sample: false,
    notice: null,
    analysis: runActiveDetectors({ mint: address, calls }),
  };
}

export function demoHttpStatus(result: DemoCaptureResult): number {
  if (!result.configured) return 503;
  if (result.calls.some((call) => call.httpStatus >= 200 && call.httpStatus < 300)) return 200;
  if (result.errors.some((error) => error.code === "UNAUTHORIZED")) return 401;
  if (result.errors.some((error) => error.code === "RATE_LIMITED")) return 429;
  if (result.errors.some((error) => error.code === "NOT_FOUND")) return 404;
  if (result.errors.length > 0) return 502;
  return 200;
}
