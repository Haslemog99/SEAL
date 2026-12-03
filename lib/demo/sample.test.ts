import { describe, expect, it } from "vitest";

import { buildSampleDemo } from "@/lib/demo/sample";
import { verifyEvidencePack } from "@/lib/evidence/capture";

describe("sample findings", () => {
  it("runs both detectors on fixtures and keeps the pack consistent", () => {
    const demo = buildSampleDemo("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");
    expect(demo.sample).toBe(true);
    expect(demo.notice).toContain("not fetched from CoinGecko");
    expect(demo.pack && verifyEvidencePack(demo.pack)).toEqual({ ok: true });
    const statuses = new Set(demo.analysis?.findings.map((finding) => finding.status));
    expect(statuses.has("flag")).toBe(true);
    expect(statuses.has("clear")).toBe(true);
    expect(statuses.has("insufficient_data")).toBe(true);
    expect(demo.analysis?.verdict.label).toBe("SEAL");
    expect(JSON.stringify(demo)).not.toContain("x-cg-pro-api-key");
  });
});
