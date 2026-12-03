import { cite, findCall, makeFinding, parseCallBody, unavailableFinding } from "@/lib/detectors/cite";
import { AUTHORITY_THRESHOLDS, GT_COMPONENTS, type GtComponent } from "@/lib/detectors/thresholds";
import type { Detector, Finding } from "@/lib/detectors/types";
import type { EvidenceCall } from "@/lib/evidence/types";

const DETECTOR_ID = "authority_coingecko" as const;

const FIELD_IDS = [
  "authority.mint",
  "authority.freeze",
  "authority.honeypot",
  "authority.gt_score",
  ...GT_COMPONENTS.map((component) => `authority.gt_${component}`),
] as const;

export const authorityDetector: Detector = {
  id: DETECTOR_ID,
  title: "Authority and Coingecko risk",
  summary:
    "Mint authority, freeze authority, Coingecko's GT Score and breakdown, and Coingecko's honeypot flag.",
  detect({ calls }) {
    const call = findCall(calls, "token_info");
    if (!call) {
      return FIELD_IDS.map((id) =>
        unavailableFinding({
          id,
          detectorId: DETECTOR_ID,
          title: "Token info was not captured",
          what: "token info",
        }),
      );
    }
    const parsed = parseCallBody(call);
    if (!parsed.ok) {
      return [
        unavailableFinding({
          id: "authority.token_info",
          detectorId: DETECTOR_ID,
          title: "Token info could not be read",
          what: "token info",
          call,
        }),
      ];
    }
    const attributes = readAttributes(parsed.value);
    if (!attributes) {
      return [
        unavailableFinding({
          id: "authority.token_info",
          detectorId: DETECTOR_ID,
          title: "Token info had no attributes",
          what: "token info",
          call,
        }),
      ];
    }
    return [
      authorityField(call, attributes, "mint_authority", "authority.mint", "Mint authority"),
      authorityField(call, attributes, "freeze_authority", "authority.freeze", "Freeze authority"),
      honeypotField(call, attributes),
      gtScoreField(call, attributes),
      ...GT_COMPONENTS.map((component) => gtComponentField(call, attributes, component)),
    ];
  },
};

function readAttributes(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== "object") return undefined;
  const data = (value as Record<string, unknown>).data;
  if (!data || typeof data !== "object") return undefined;
  const attributes = (data as Record<string, unknown>).attributes;
  if (!attributes || typeof attributes !== "object") return undefined;
  return attributes as Record<string, unknown>;
}

function authorityField(
  call: EvidenceCall,
  attributes: Record<string, unknown>,
  key: "mint_authority" | "freeze_authority",
  id: string,
  title: string,
): Finding {
  const citation = cite(call, `/data/attributes/${key}`);
  if (!Object.prototype.hasOwnProperty.call(attributes, key)) {
    return makeFinding({
      id,
      detectorId: DETECTOR_ID,
      status: "insufficient_data",
      severity: "info",
      title,
      explanation: `Coingecko's token info did not include ${key}. SEAL marks that insufficient data rather than clear.`,
      citations: [citation],
    });
  }
  const value = attributes[key];
  if (value === null || value === "") {
    return makeFinding({
      id,
      detectorId: DETECTOR_ID,
      status: "insufficient_data",
      severity: "info",
      title,
      explanation: `Coingecko returned ${key} as empty. SEAL does not treat a missing authority as revoked.`,
      citations: [citation],
      observed: { [key]: value === null ? null : "" },
    });
  }
  if (typeof value !== "string") {
    return makeFinding({
      id,
      detectorId: DETECTOR_ID,
      status: "insufficient_data",
      severity: "info",
      title,
      explanation: `Coingecko returned ${key} in an unexpected shape. SEAL marks that insufficient data.`,
      citations: [citation],
    });
  }
  if (value.toLowerCase() === "no") {
    return makeFinding({
      id,
      detectorId: DETECTOR_ID,
      status: "clear",
      severity: "info",
      title,
      explanation: `Coingecko reports ${key} as "no". SEAL reads that as revoked. An address in this field would be a flag.`,
      citations: [citation],
      observed: { [key]: value },
    });
  }
  return makeFinding({
    id,
    detectorId: DETECTOR_ID,
    status: "flag",
    severity: "high",
    title: `${title} is still active`,
    explanation: `Coingecko reports ${key} as ${value}. That address can still ${key === "mint_authority" ? "mint more supply" : "freeze holder accounts"}. SEAL flags any value other than "no".`,
    citations: [citation],
    observed: { [key]: value },
  });
}

function honeypotField(call: EvidenceCall, attributes: Record<string, unknown>): Finding {
  const citation = cite(call, "/data/attributes/is_honeypot");
  const value = attributes.is_honeypot;
  if (value === true) {
    return makeFinding({
      id: "authority.honeypot",
      detectorId: DETECTOR_ID,
      status: "flag",
      severity: "critical",
      title: "Coingecko honeypot flag",
      explanation:
        "Coingecko reports is_honeypot as true. SEAL treats that as a critical flag. The flag is Coingecko's, not a SEAL score.",
      citations: [citation],
      observed: { is_honeypot: "true" },
    });
  }
  if (value === false) {
    return makeFinding({
      id: "authority.honeypot",
      detectorId: DETECTOR_ID,
      status: "clear",
      severity: "info",
      title: "Coingecko honeypot flag",
      explanation:
        "Coingecko reports is_honeypot as false. That is Coingecko's flag, not a SEAL guarantee that the token can be sold.",
      citations: [citation],
      observed: { is_honeypot: "false" },
    });
  }
  const observed = value === "unknown" ? "unknown" : null;
  return makeFinding({
    id: "authority.honeypot",
    detectorId: DETECTOR_ID,
    status: "insufficient_data",
    severity: "info",
    title: "Coingecko honeypot flag",
    explanation:
      value === "unknown"
        ? "Coingecko reports is_honeypot as unknown. SEAL does not treat unknown as clear."
        : "Coingecko did not return a honeypot value of true, false, or unknown. SEAL marks that insufficient data.",
    citations: [citation],
    observed: { is_honeypot: observed },
  });
}

function gtScoreField(call: EvidenceCall, attributes: Record<string, unknown>): Finding {
  const citation = cite(call, "/data/attributes/gt_score");
  const score = attributes.gt_score;
  if (typeof score !== "number" || !Number.isFinite(score)) {
    return makeFinding({
      id: "authority.gt_score",
      detectorId: DETECTOR_ID,
      status: "insufficient_data",
      severity: "info",
      title: "Coingecko GT Score",
      explanation:
        "Coingecko's GT Score was missing from token info. SEAL does not invent a score. GT Score is Coingecko's GeckoTerminal score, not a SEAL score.",
      citations: [citation],
      thresholds: {
        coingeckoGtScoreHighMax: AUTHORITY_THRESHOLDS.coingeckoGtScoreHighMax,
        coingeckoGtScoreMediumMax: AUTHORITY_THRESHOLDS.coingeckoGtScoreMediumMax,
      },
    });
  }
  const thresholds = {
    coingeckoGtScoreHighMax: AUTHORITY_THRESHOLDS.coingeckoGtScoreHighMax,
    coingeckoGtScoreMediumMax: AUTHORITY_THRESHOLDS.coingeckoGtScoreMediumMax,
  };
  if (score <= AUTHORITY_THRESHOLDS.coingeckoGtScoreHighMax) {
    return makeFinding({
      id: "authority.gt_score",
      detectorId: DETECTOR_ID,
      status: "flag",
      severity: "high",
      title: "Coingecko GT Score is low",
      explanation: `Coingecko's GT Score is ${score}. SEAL flags a Coingecko GT Score at or below ${AUTHORITY_THRESHOLDS.coingeckoGtScoreHighMax}. This is Coingecko's GeckoTerminal score, not a SEAL score.`,
      citations: [citation],
      thresholds,
      observed: { coingeckoGtScore: score },
    });
  }
  if (score <= AUTHORITY_THRESHOLDS.coingeckoGtScoreMediumMax) {
    return makeFinding({
      id: "authority.gt_score",
      detectorId: DETECTOR_ID,
      status: "flag",
      severity: "medium",
      title: "Coingecko GT Score is moderate",
      explanation: `Coingecko's GT Score is ${score}. SEAL flags a Coingecko GT Score at or below ${AUTHORITY_THRESHOLDS.coingeckoGtScoreMediumMax} and above ${AUTHORITY_THRESHOLDS.coingeckoGtScoreHighMax}. This is Coingecko's GeckoTerminal score, not a SEAL score.`,
      citations: [citation],
      thresholds,
      observed: { coingeckoGtScore: score },
    });
  }
  return makeFinding({
    id: "authority.gt_score",
    detectorId: DETECTOR_ID,
    status: "clear",
    severity: "info",
    title: "Coingecko GT Score",
    explanation: `Coingecko's GT Score is ${score}, above SEAL's review threshold of ${AUTHORITY_THRESHOLDS.coingeckoGtScoreMediumMax}. This is Coingecko's GeckoTerminal score, not a SEAL score.`,
    citations: [citation],
    thresholds,
    observed: { coingeckoGtScore: score },
  });
}

function gtComponentField(
  call: EvidenceCall,
  attributes: Record<string, unknown>,
  component: GtComponent,
): Finding {
  const citation = cite(call, `/data/attributes/gt_score_details/${component}`);
  const details = attributes.gt_score_details;
  const thresholds = { coingeckoGtComponentMax: AUTHORITY_THRESHOLDS.coingeckoGtComponentMax };
  if (!details || typeof details !== "object" || !Object.prototype.hasOwnProperty.call(details, component)) {
    return makeFinding({
      id: `authority.gt_${component}`,
      detectorId: DETECTOR_ID,
      status: "insufficient_data",
      severity: "info",
      title: `Coingecko GT Score ${component}`,
      explanation: `Coingecko's GT Score breakdown did not include "${component}". SEAL marks that insufficient data. The breakdown is Coingecko's, not a SEAL score.`,
      citations: [citation],
      thresholds,
    });
  }
  const value = (details as Record<string, unknown>)[component];
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return makeFinding({
      id: `authority.gt_${component}`,
      detectorId: DETECTOR_ID,
      status: "insufficient_data",
      severity: "info",
      title: `Coingecko GT Score ${component}`,
      explanation: `Coingecko's GT Score component "${component}" was not a number. SEAL marks that insufficient data. It is part of Coingecko's score, not a SEAL score.`,
      citations: [citation],
      thresholds,
    });
  }
  if (value <= AUTHORITY_THRESHOLDS.coingeckoGtComponentMax) {
    return makeFinding({
      id: `authority.gt_${component}`,
      detectorId: DETECTOR_ID,
      status: "flag",
      severity: "medium",
      title: `Coingecko GT Score ${component} is low`,
      explanation: `Coingecko's GT Score component "${component}" is ${value}, at or below SEAL's threshold of ${AUTHORITY_THRESHOLDS.coingeckoGtComponentMax}. This component is Coingecko's, not a SEAL score.`,
      citations: [citation],
      thresholds,
      observed: { [component]: value },
    });
  }
  return makeFinding({
    id: `authority.gt_${component}`,
    detectorId: DETECTOR_ID,
    status: "clear",
    severity: "info",
    title: `Coingecko GT Score ${component}`,
    explanation: `Coingecko's GT Score component "${component}" is ${value}, above SEAL's threshold of ${AUTHORITY_THRESHOLDS.coingeckoGtComponentMax}. This component is Coingecko's, not a SEAL score.`,
    citations: [citation],
    thresholds,
    observed: { [component]: value },
  });
}
