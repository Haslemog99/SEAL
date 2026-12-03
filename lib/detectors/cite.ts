import type { Citation, DetectorId, Finding, FindingStatus, Severity } from "@/lib/detectors/types";
import type { EvidenceCall, EvidenceOperation } from "@/lib/evidence/types";

export function findCall(
  calls: EvidenceCall[],
  operation: EvidenceOperation,
): EvidenceCall | undefined {
  const matches = calls.filter((call) => call.operation === operation);
  const ok = matches.filter((call) => call.httpStatus >= 200 && call.httpStatus < 300);
  return ok.at(-1) ?? matches.at(-1);
}

export function cite(call: EvidenceCall, jsonPointer: string): Citation {
  return {
    captureId: call.id,
    operation: call.operation,
    endpoint: call.endpoint,
    bodySha256: call.bodySha256,
    jsonPointer,
  };
}

export function parseCallBody(
  call: EvidenceCall,
): { ok: true; value: unknown } | { ok: false; reason: string } {
  if (call.httpStatus < 200 || call.httpStatus >= 300) {
    return { ok: false, reason: `CoinGecko returned HTTP ${call.httpStatus}.` };
  }
  try {
    return { ok: true, value: JSON.parse(call.rawBody) as unknown };
  } catch {
    return { ok: false, reason: "The stored body is not JSON." };
  }
}

/** RFC 6901. Empty pointer is the whole document. `null` is a found value. */
export function readJsonPointer(value: unknown, pointer: string): { found: boolean; value: unknown } {
  if (pointer === "") return { found: true, value };
  if (!pointer.startsWith("/")) return { found: false, value: undefined };
  const parts = pointer
    .slice(1)
    .split("/")
    .map((part) => part.replaceAll("~1", "/").replaceAll("~0", "~"));
  let current: unknown = value;
  for (const part of parts) {
    if (Array.isArray(current)) {
      if (!/^\d+$/.test(part)) return { found: false, value: undefined };
      const index = Number(part);
      if (index >= current.length) return { found: false, value: undefined };
      current = current[index];
      continue;
    }
    if (!current || typeof current !== "object") return { found: false, value: undefined };
    const record = current as Record<string, unknown>;
    if (!Object.prototype.hasOwnProperty.call(record, part)) return { found: false, value: undefined };
    current = record[part];
  }
  return { found: true, value: current };
}

export function makeFinding(input: {
  id: string;
  detectorId: DetectorId;
  status: FindingStatus;
  severity: Severity;
  title: string;
  explanation: string;
  citations?: Citation[];
  thresholds?: Record<string, number>;
  observed?: Record<string, string | number | null>;
}): Finding {
  return {
    id: input.id,
    detectorId: input.detectorId,
    status: input.status,
    severity: input.severity,
    title: input.title,
    explanation: input.explanation,
    citations: input.citations ?? [],
    thresholds: input.thresholds ?? {},
    observed: input.observed ?? {},
  };
}

export function unavailableFinding(input: {
  id: string;
  detectorId: DetectorId;
  title: string;
  what: string;
  call?: EvidenceCall;
}): Finding {
  const citation = input.call ? [cite(input.call, "")] : [];
  let reason = `No ${input.what} call was captured.`;
  if (input.call) {
    const parsed = parseCallBody(input.call);
    reason = parsed.ok ? "The stored response did not include a usable body." : parsed.reason;
  }
  return makeFinding({
    id: input.id,
    detectorId: input.detectorId,
    status: "insufficient_data",
    severity: "info",
    title: input.title,
    explanation: `${reason} SEAL marks this insufficient data rather than clear.`,
    citations: citation,
  });
}
