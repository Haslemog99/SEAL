import { describe, expect, it } from "vitest";

import { aggregateSealVerdict } from "@/lib/detectors/aggregate";
import { runActiveDetectors } from "@/lib/detectors/run";
import { makeFinding } from "@/lib/detectors/cite";
import type { Finding } from "@/lib/detectors/types";

function finding(status: Finding["status"], severity: Finding["severity"]): Finding {
  return makeFinding({
    id: `${status}-${severity}`,
    detectorId: "authority_coingecko",
    status,
    severity,
    title: "Example",
    explanation: "Example finding.",
  });
}

describe("SEAL verdict", () => {
  it("scores only flags, and insufficient data blocks a clean bill", () => {
    const clean = aggregateSealVerdict([finding("clear", "info"), finding("clear", "info")]);
    expect(clean.label).toBe("SEAL");
    expect(clean.score).toBe(100);
    expect(clean.band).toBe("low_concern");
    expect(clean.disclaimer).toContain("This score is SEAL's");
    expect(clean.disclaimer).toContain("not Coingecko's GT Score");
    expect(clean.coverage).toBe("authority_and_holders");

    const critical = aggregateSealVerdict([finding("flag", "critical"), finding("clear", "info")]);
    expect(critical.score).toBe(60);
    expect(critical.band).toBe("review");

    const provisional = aggregateSealVerdict([
      finding("flag", "critical"),
      finding("insufficient_data", "info"),
    ]);
    expect(provisional.score).toBe(60);
    expect(provisional.band).toBe("incomplete");
    expect(provisional.headline).toContain("insufficient data");

    const severe = aggregateSealVerdict([finding("flag", "critical"), finding("flag", "critical")]);
    expect(severe.score).toBe(20);
    expect(severe.band).toBe("high_concern");

    const empty = aggregateSealVerdict([]);
    expect(empty.score).toBeNull();
    expect(empty.band).toBe("incomplete");
  });

  it("runs the authority and holder detectors and leaves 3 and 4 out", () => {
    const analysis = runActiveDetectors({ mint: "mint", calls: [] });
    const ids = new Set(analysis.findings.map((item) => item.detectorId));
    expect(ids).toEqual(new Set(["authority_coingecko", "holder_concentration"]));
    expect(analysis.verdict.detectors).toEqual(["authority_coingecko", "holder_concentration"]);
    expect(analysis.verdict.band).toBe("incomplete");
  });
});