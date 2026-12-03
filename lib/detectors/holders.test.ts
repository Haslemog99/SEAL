import { describe, expect, it } from "vitest";

import { readJsonPointer } from "@/lib/detectors/cite";
import { evidenceCall, holdersChartBody, tokenInfoBody, topHoldersBody } from "@/lib/detectors/fixtures";
import { holderDetector } from "@/lib/detectors/holders";
import { HOLDER_THRESHOLDS } from "@/lib/detectors/thresholds";
import type { Finding } from "@/lib/detectors/types";
import type { EvidenceCall } from "@/lib/evidence/types";

const HOLDERS = "/onchain/networks/solana/tokens/mint/top_holders";
const CHART = "/onchain/networks/solana/tokens/mint/holders_chart";
const INFO = "/onchain/networks/solana/tokens/mint/info";
const DEV = "DevWallet111";

function detect(calls: EvidenceCall[]): Finding[] {
  return holderDetector.detect({ mint: "mint", calls });
}

function byId(findings: Finding[], id: string): Finding {
  const finding = findings.find((item) => item.id === id);
  if (!finding) throw new Error(`missing finding ${id}`);
  return finding;
}

function holders(percentages: number[], addresses?: string[]): EvidenceCall {
  return evidenceCall("top_holders", HOLDERS, topHoldersBody(percentages, addresses));
}

function chart(points: Array<[string, number]>, status = 200): EvidenceCall {
  return evidenceCall("holders_chart", CHART, holdersChartBody(points), status);
}

function info(overrides: Record<string, unknown>): EvidenceCall {
  return evidenceCall("token_info", INFO, tokenInfoBody(overrides));
}

describe("holder detector", () => {
  it("flags elevated and severe top-10 share and shows the thresholds", () => {
    const elevated = holders([12, 8, 7, 6, 5, 4, 4, 3, 3, 3]);
    const elevatedFinding = byId(detect([elevated]), "holders.top10");
    expect(elevatedFinding).toMatchObject({ status: "flag", severity: "medium" });
    expect(elevatedFinding.observed.top10SharePct).toBe(55);
    expect(elevatedFinding.thresholds).toMatchObject({
      top10ShareElevatedPct: HOLDER_THRESHOLDS.top10ShareElevatedPct,
      top10ShareSeverePct: HOLDER_THRESHOLDS.top10ShareSeverePct,
    });
    expect(elevatedFinding.citations[0]?.jsonPointer).toBe("/data/attributes/holders");

    const severe = holders([20, 15, 10, 8, 7, 5, 4, 3, 2, 1]);
    expect(byId(detect([severe]), "holders.top10")).toMatchObject({ status: "flag", severity: "high" });

    const calm = holders([3, 2, 2, 2, 1, 1, 1, 1, 1, 1]);
    const clear = byId(detect([calm]), "holders.top10");
    expect(clear.status).toBe("clear");
    expect(clear.explanation).toContain(`${HOLDER_THRESHOLDS.top10ShareElevatedPct}%`);
  });

  it("flags single-holder dominance from the largest row and cites that percentage", () => {
    const call = holders([45, 2, 1], ["whale", "b", "c"]);
    const severe = byId(detect([call]), "holders.single");
    expect(severe).toMatchObject({ status: "flag", severity: "high" });
    expect(severe.citations[0]?.jsonPointer).toBe("/data/attributes/holders/0/percentage");
    const parsed = JSON.parse(call.rawBody) as unknown;
    expect(readJsonPointer(parsed, severe.citations[0]?.jsonPointer ?? "").value).toBe("45.0000");

    expect(byId(detect([holders([25, 5])]), "holders.single")).toMatchObject({
      status: "flag",
      severity: "medium",
    });
    expect(byId(detect([holders([5, 4, 3])]), "holders.single").status).toBe("clear");
  });

  it("fills Solana buckets only when the list or the holder count supports them", () => {
    const full = Array.from({ length: 40 }, () => 0.5);
    const fullFinding = byId(detect([holders(full)]), "holders.buckets");
    expect(fullFinding.status).toBe("clear");
    expect(fullFinding.observed).toMatchObject({ top_10: 5, "11_20": 5, "21_40": 10, rest: 80 });
    expect(fullFinding.thresholds.solanaTopHoldersCap).toBe(40);

    const short = holders([20, 20, 20, 20, 20]);
    const counted = chart([
      ["2026-12-01T00:00:00Z", 5],
      ["2026-12-02T00:00:00Z", 5],
      ["2026-12-03T00:00:00Z", 5],
    ]);
    const complete = byId(detect([short, counted]), "holders.buckets");
    expect(complete.status).toBe("clear");
    expect(complete.observed).toMatchObject({ top_10: 100, "11_20": 0, "21_40": 0, rest: 0 });

    const truncated = byId(detect([holders([5, 5, 5, 5, 5, 5, 5, 5, 5, 5])]), "holders.buckets");
    expect(truncated.status).toBe("insufficient_data");
    expect(truncated.observed["11_20"]).toBeNull();
    expect(truncated.explanation).toContain("insufficient data");
  });

  it("flags developer holding from the matching top holder or from token info", () => {
    const matched = holders([30, 5, 5], [DEV, "other", "third"]);
    const infoCall = info({ developer_address: DEV, developer_holding_percentage: "30" });
    const severe = byId(detect([matched, infoCall]), "holders.dev");
    expect(severe).toMatchObject({ status: "flag", severity: "high" });
    expect(severe.observed.source).toBe("top_holders");
    expect(severe.citations.some((item) => item.jsonPointer.includes("/holders/0/percentage"))).toBe(true);

    const elevated = holders([12, 4], [DEV, "other"]);
    expect(byId(detect([elevated, info({ developer_address: DEV })]), "holders.dev")).toMatchObject({
      status: "flag",
      severity: "medium",
    });

    const small = holders([4, 4], [DEV, "other"]);
    expect(byId(detect([small, info({ developer_address: DEV })]), "holders.dev").status).toBe("clear");

    const listedElsewhere = holders([8, 8, 8]);
    const fromInfo = byId(
      detect([listedElsewhere, info({ developer_address: DEV, developer_holding_percentage: "15.5" })]),
      "holders.dev",
    );
    expect(fromInfo).toMatchObject({ status: "flag", severity: "medium" });
    expect(fromInfo.observed.source).toBe("token_info");
    expect(fromInfo.explanation).toContain("developer_holding_percentage");

    expect(byId(detect([holders([5, 5, 5])]), "holders.dev").status).toBe("insufficient_data");
  });

  it("flags holder-count spikes and drops, and refuses a short chart", () => {
    const spike = chart([
      ["2026-12-01T00:00:00Z", 100],
      ["2026-12-02T00:00:00Z", 110],
      ["2026-12-03T00:00:00Z", 250],
    ]);
    const spiked = byId(detect([spike]), "holders.chart_spike");
    expect(spiked).toMatchObject({ status: "flag", severity: "high" });
    expect(spiked.thresholds.holderCountSpikeSevereRatio).toBe(HOLDER_THRESHOLDS.holderCountSpikeSevereRatio);
    expect(byId(detect([spike]), "holders.chart_drop").status).toBe("clear");

    const mildSpike = chart([
      ["2026-12-01", 100],
      ["2026-12-02", 100],
      ["2026-12-03", 160],
    ]);
    expect(byId(detect([mildSpike]), "holders.chart_spike")).toMatchObject({
      status: "flag",
      severity: "medium",
    });

    const drop = chart([
      ["2026-12-01T00:00:00Z", 200],
      ["2026-12-02T00:00:00Z", 190],
      ["2026-12-03T00:00:00Z", 95],
    ]);
    expect(byId(detect([drop]), "holders.chart_drop")).toMatchObject({ status: "flag", severity: "high" });

    const mildDrop = chart([
      ["2026-12-01T00:00:00Z", 100],
      ["2026-12-02T00:00:00Z", 100],
      ["2026-12-03T00:00:00Z", 60],
    ]);
    expect(byId(detect([mildDrop]), "holders.chart_drop")).toMatchObject({
      status: "flag",
      severity: "medium",
    });

    const flat = chart([
      ["2026-12-01T00:00:00Z", 100],
      ["2026-12-02T00:00:00Z", 104],
      ["2026-12-03T00:00:00Z", 108],
    ]);
    expect(byId(detect([flat]), "holders.chart_spike").status).toBe("clear");
    expect(byId(detect([flat]), "holders.chart_drop").status).toBe("clear");

    const short = chart([
      ["2026-12-01T00:00:00Z", 100],
      ["2026-12-02T00:00:00Z", 400],
    ]);
    expect(byId(detect([short]), "holders.chart_spike").status).toBe("insufficient_data");
    expect(byId(detect([short]), "holders.chart_drop").status).toBe("insufficient_data");
    expect(byId(detect([]), "holders.chart_spike").status).toBe("insufficient_data");
  });

  it("does not treat a failed holder response as a clear", () => {
    const failed = evidenceCall("top_holders", HOLDERS, { error: "missing" }, 404);
    const finding = byId(detect([failed]), "holders.top10");
    expect(finding.status).toBe("insufficient_data");
    expect(finding.citations[0]?.captureId).toBe(failed.id);
    expect(finding.explanation.toLowerCase()).not.toContain("pass");
  });
});
