import { randomUUID } from "node:crypto";

import { canonicalJson } from "@/lib/evidence/canonical";
import { sha256Hex } from "@/lib/evidence/hash";
import {
  EVIDENCE_SCHEMA_VERSION,
  type EvidenceCall,
  type EvidenceOperation,
  type EvidencePack,
} from "@/lib/evidence/types";

const REDACTED = "[redacted]";
const MIN_SECRET_LENGTH = 8;

export type CaptureInput = {
  operation: EvidenceOperation;
  endpoint: string;
  path: Record<string, string>;
  query: Record<string, string>;
  requestedAt: Date;
  servedAt: Date;
  httpStatus: number;
  rawBody: string;
  durationMs: number;
  cacheHit?: boolean;
  secrets?: readonly string[];
  id?: string;
};

export function captureResponse(input: CaptureInput): EvidenceCall {
  const { text, redacted } = redactSecrets(input.rawBody, input.secrets ?? []);
  return {
    schemaVersion: EVIDENCE_SCHEMA_VERSION,
    id: input.id ?? randomUUID(),
    source: "coingecko",
    operation: input.operation,
    method: "GET",
    endpoint: input.endpoint,
    params: {
      path: sortedRecord(input.path),
      query: sortedRecord(input.query),
    },
    requestedAt: input.requestedAt.toISOString(),
    servedAt: input.servedAt.toISOString(),
    httpStatus: input.httpStatus,
    rawBody: text,
    bodySha256: sha256Hex(text),
    redacted,
    durationMs: Math.max(0, Math.round(input.durationMs)),
    cacheHit: input.cacheHit ?? false,
  };
}

export function buildEvidencePack(input: {
  mint: string;
  observedAt: Date;
  calls: EvidenceCall[];
}): EvidencePack {
  const pack: EvidencePack = {
    schemaVersion: EVIDENCE_SCHEMA_VERSION,
    subject: { network: "solana", mint: input.mint },
    observedAt: input.observedAt.toISOString(),
    calls: input.calls,
    packSha256: "",
  };
  pack.packSha256 = hashPack(pack);
  return pack;
}

export type PackVerification =
  | { ok: true }
  | { ok: false; reason: string };

/** Re-hash a pack. This checks internal consistency, not a fresh upstream fetch. */
export function verifyEvidencePack(pack: EvidencePack): PackVerification {
  for (let index = 0; index < pack.calls.length; index += 1) {
    const call = pack.calls[index];
    if (!call) return { ok: false, reason: `Call ${index} is missing.` };
    if (sha256Hex(call.rawBody) !== call.bodySha256) {
      return { ok: false, reason: `Call ${index} body does not match bodySha256.` };
    }
  }
  const expected = hashPack(pack);
  if (expected !== pack.packSha256) {
    return { ok: false, reason: "Pack hash does not match the citation fields." };
  }
  return { ok: true };
}

function hashPack(pack: EvidencePack): string {
  return sha256Hex(canonicalJson(packPayload(pack)));
}

function packPayload(pack: EvidencePack) {
  return {
    schemaVersion: pack.schemaVersion,
    subject: {
      network: pack.subject.network,
      mint: pack.subject.mint,
    },
    observedAt: pack.observedAt,
    calls: pack.calls.map((call) => ({
      source: call.source,
      operation: call.operation,
      method: call.method,
      endpoint: call.endpoint,
      params: call.params,
      requestedAt: call.requestedAt,
      httpStatus: call.httpStatus,
      bodySha256: call.bodySha256,
      redacted: call.redacted,
    })),
  };
}

function redactSecrets(body: string, secrets: readonly string[]): { text: string; redacted: boolean } {
  let text = body;
  let redacted = false;
  for (const secret of secrets) {
    if (secret.length < MIN_SECRET_LENGTH || !text.includes(secret)) continue;
    text = text.split(secret).join(REDACTED);
    redacted = true;
  }
  return { text, redacted };
}

function sortedRecord(input: Record<string, string>): Record<string, string> {
  const sorted: Record<string, string> = {};
  for (const key of Object.keys(input).sort()) {
    const value = input[key];
    if (value !== undefined) sorted[key] = value;
  }
  return sorted;
}
