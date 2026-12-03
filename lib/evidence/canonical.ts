/**
 * Deterministic JSON. Object keys are sorted, array order is preserved,
 * and `undefined` object fields are dropped. This is the form we hash for
 * an evidence pack. It is not applied to upstream bodies: those are hashed
 * as the exact response text.
 */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(normalize(value));
}

function normalize(value: unknown): unknown {
  if (value === null) return null;
  if (typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new Error("Cannot canonicalize a non-finite number.");
    }
    return value;
  }
  if (Array.isArray(value)) return value.map((entry) => normalize(entry));
  if (typeof value === "object") {
    const source = value as Record<string, unknown>;
    const normalized: Record<string, unknown> = {};
    for (const key of Object.keys(source).sort()) {
      const child = source[key];
      if (child !== undefined) normalized[key] = normalize(child);
    }
    return normalized;
  }
  throw new Error("Cannot canonicalize this value.");
}
