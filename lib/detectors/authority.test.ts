import { describe, expect, it } from "vitest";

import { readJsonPointer } from "@/lib/detectors/cite";
import { authorityDetector } from "@/lib/detectors/authority";
import { evidenceCall, tokenInfoBody } from "@/lib/detectors/fixtures";
import { AUTHORITY_THRESHOLDS } from "@/lib/detectors/thresholds";
import type { Finding } from "@/lib/detectors/types";
import type { EvidenceCall } from "@/lib/evidence/types";

const ENDPOINT = "/onchain/networks/solana/tokens/mint/info";

function info(overrides: Record<string, unknown> = {}, status = 200): EvidenceCall {
  return evidenceCall("token_info", ENDPOINT, tokenInfoBody(overrides), status);
}

function detect(calls: EvidenceCall[]): Finding[] {
  return authorityDetector.detect({ mint: "mint", calls });
}

function byId(findings: Finding[], id: string): Finding {
  const finding = findings.find((item) => item.id === id);
  if (!finding) throw new Error(`missing finding ${id}`);
  return finding;
}

function expectPointer(finding: Finding, call: EvidenceCall) {
  const citation = finding.citations[0];
  expect(citation?.captureId).toBe(call.id);
  expect(citation?.endpoint).toBe(call.endpoint);
  expect(citation?.bodySha256).toBe(call.bodySha256);
  const parsed = JSON.parse(call.rawBody) as unknown;
  expect(readJsonPointer(parsed, citation?.jsonPointer ?? "").found).toBe(true);
}

describe("authority detector", () => {
  it("flags an active mint or freeze authority and clears a revoked one", () => {
    const active = info({ mint_authority: "MintAuth111", freeze_authority: "FreezeAuth111" });
    const activeFindings = detect([active]);
    const mint = byId(activeFindings, "authority.mint");
    const freeze = byId(activeFindings, "authority.freeze");
    expect(mint).toMatchObject({ status: "flag", severity: "high" });
    expect(freeze).toMatchObject({ status: "flag", severity: "high" });
    expect(mint.explanation).toContain("MintAuth111");
    expectPointer(mint, active);
    expectPointer(freeze, active);

    const revoked = info({ mint_authority: "no", freeze_authority: "NO" });
    const revokedFindings = detect([revoked]);
    expect(byId(revokedFindings, "authority.mint").status).toBe("clear");
    expect(byId(revokedFindings, "authority.freeze").status).toBe("clear");
  });

  it("treats a null, empty, or missing authority as insufficient data", () => {
    const empty = info({ mint_authority: null, freeze_authority: "" });
    const findings = detect([empty]);
    expect(byId(findings, "authority.mint").status).toBe("insufficient_data");
    expect(byId(findings, "authority.freeze").status).toBe("insufficient_data");

    const body = tokenInfoBody();
    delete (body.data.attributes as { mint_authority?: string }).mint_authority;
    const missing = evidenceCall("token_info", ENDPOINT, body);
    expect(byId(detect([missing]), "authority.mint").status).toBe("insufficient_data");
  });

  it("flags a Coingecko honeypot, clears false, and does not pass unknown", () => {
    expect(byId(detect([info({ is_honeypot: true })]), "authority.honeypot")).toMatchObject({
      status: "flag",
      severity: "critical",
    });
    const clear = byId(detect([info({ is_honeypot: false })]), "authority.honeypot");
    expect(clear.status).toBe("clear");
    expect(clear.explanation).toContain("Coingecko");
    const unknown = byId(detect([info({ is_honeypot: "unknown" })]), "authority.honeypot");
    expect(unknown.status).toBe("insufficient_data");
    expect(unknown.explanation.toLowerCase()).not.toContain("pass");
  });

  it("labels GT Score as Coingecko's across low, moderate, and clear bands", () => {
    const lowCall = info({ gt_score: 38 });
    const low = byId(detect([lowCall]), "authority.gt_score");
    expect(low).toMatchObject({ status: "flag", severity: "high" });
    expect(low.thresholds.coingeckoGtScoreHighMax).toBe(AUTHORITY_THRESHOLDS.coingeckoGtScoreHighMax);
    expect(low.explanation).toContain("Coingecko's GT Score");
    expect(low.explanation).toContain("not a SEAL score");
    expectPointer(low, lowCall);

    const mid = byId(detect([info({ gt_score: 55 })]), "authority.gt_score");
    expect(mid).toMatchObject({ status: "flag", severity: "medium" });

    const high = byId(detect([info({ gt_score: 82 })]), "authority.gt_score");
    expect(high.status).toBe("clear");
    expect(high.explanation).toContain("not a SEAL score");

    const stripped = tokenInfoBody();
    delete (stripped.data.attributes as { gt_score?: number }).gt_score;
    const missingScore = evidenceCall("token_info", ENDPOINT, stripped);
    expect(byId(detect([missingScore]), "authority.gt_score").status).toBe("insufficient_data");
  });

  it("flags a weak GT Score component and marks a missing component insufficient", () => {
    const details = { pool: 10, transaction: 90, creation: 90, info: 90, holders: 90 };
    const weak = byId(detect([info({ gt_score_details: details })]), "authority.gt_pool");
    expect(weak).toMatchObject({ status: "flag", severity: "medium" });
    expect(weak.explanation).toContain("not a SEAL score");
    expect(weak.thresholds.coingeckoGtComponentMax).toBe(AUTHORITY_THRESHOLDS.coingeckoGtComponentMax);

    const partial = { pool: 80, transaction: 80, creation: 80, info: 80 };
    expect(byId(detect([info({ gt_score_details: partial })]), "authority.gt_holders").status).toBe(
      "insufficient_data",
    );
  });

  it("cites a failed token-info call instead of calling the token clear", () => {
    const failed = info({}, 404);
    const findings = detect([failed]);
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ status: "insufficient_data", id: "authority.token_info" });
    expect(findings[0]?.citations[0]?.bodySha256).toBe(failed.bodySha256);
    expect(detect([]).every((finding) => finding.status === "insufficient_data")).toBe(true);
  });
});
