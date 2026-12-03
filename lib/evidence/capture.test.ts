import { describe, expect, it } from "vitest";

import { canonicalJson } from "@/lib/evidence/canonical";
import { buildEvidencePack, captureResponse, verifyEvidencePack } from "@/lib/evidence/capture";
import { sha256Hex } from "@/lib/evidence/hash";
import type { EvidenceCall } from "@/lib/evidence/types";

const WHEN = new Date("2026-12-03T15:00:00.000Z");
const LATER = new Date("2026-12-03T15:05:00.000Z");

function sampleCall(rawBody: string, overrides: Partial<EvidenceCall> = {}): EvidenceCall {
  return {
    ...captureResponse({
      operation: "token_info",
      endpoint: "/onchain/networks/solana/tokens/mint/info",
      path: { address: "mint", network: "solana" },
      query: { holders: "10" },
      requestedAt: WHEN,
      servedAt: WHEN,
      httpStatus: 200,
      rawBody,
      durationMs: 12,
      secrets: ["super-secret-key"],
    }),
    ...overrides,
  };
}

describe("evidence hashing", () => {
  it("hashes the exact raw body", () => {
    expect(sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    const spaced = captureResponse({
      operation: "token_info",
      endpoint: "/onchain/networks/solana/tokens/mint/info",
      path: {},
      query: {},
      requestedAt: WHEN,
      servedAt: WHEN,
      httpStatus: 200,
      rawBody: '{"a":1}',
      durationMs: 1,
    });
    const pretty = captureResponse({
      operation: "token_info",
      endpoint: "/onchain/networks/solana/tokens/mint/info",
      path: {},
      query: {},
      requestedAt: WHEN,
      servedAt: WHEN,
      httpStatus: 200,
      rawBody: '{\n  "a": 1\n}',
      durationMs: 1,
    });
    expect(spaced.bodySha256).not.toBe(pretty.bodySha256);
    expect(spaced.bodySha256).toBe(sha256Hex('{"a":1}'));
  });

  it("redacts a server secret before hashing", () => {
    const call = sampleCall('{"note":"super-secret-key"}');
    expect(call.rawBody).toBe('{"note":"[redacted]"}');
    expect(call.redacted).toBe(true);
    expect(call.bodySha256).toBe(sha256Hex(call.rawBody));
    expect(JSON.stringify(call)).not.toContain("super-secret-key");
  });

  it("builds a pack hash that ignores delivery fields and detects tampering", () => {
    const first = sampleCall('{"ok":true}');
    const second = sampleCall('{"ok":true}', {
      id: "other-id",
      servedAt: LATER.toISOString(),
      durationMs: 999,
      cacheHit: true,
    });
    const observedAt = WHEN;
    const packA = buildEvidencePack({ mint: "mint", observedAt, calls: [first] });
    const packB = buildEvidencePack({ mint: "mint", observedAt, calls: [second] });
    expect(packA.packSha256).toBe(packB.packSha256);
    expect(verifyEvidencePack(packA)).toEqual({ ok: true });

    const tampered = structuredClone(packA);
    tampered.calls[0] = { ...tampered.calls[0]!, rawBody: '{"ok":false}' };
    expect(verifyEvidencePack(tampered).ok).toBe(false);

    const canonical = canonicalJson({ b: 1, a: { d: 2, c: 3 } });
    expect(canonical).toBe('{"a":{"c":3,"d":2},"b":1}');
  });
});
