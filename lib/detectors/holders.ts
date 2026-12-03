import { cite, findCall, makeFinding, parseCallBody, readJsonPointer } from "@/lib/detectors/cite";
import { HOLDER_THRESHOLDS } from "@/lib/detectors/thresholds";
import type { Citation, Detector, Finding } from "@/lib/detectors/types";
import type { EvidenceCall } from "@/lib/evidence/types";

const DETECTOR_ID = "holder_concentration" as const;

type HolderRow = {
  index: number;
  rank: number;
  address: string | null;
  percentage: number | null;
};

type BucketName = "top_10" | "11_20" | "21_40" | "rest";

type BucketValue = { status: "known"; pct: number } | { status: "insufficient_data" };

export const holderDetector: Detector = {
  id: DETECTOR_ID,
  title: "Holder and developer concentration",
  summary:
    "Top-holder share, single-wallet dominance, developer holding, and holder-count spikes or drops.",
  detect({ calls }) {
    const holderCall = findCall(calls, "top_holders");
    const chartCall = findCall(calls, "holders_chart");
    const infoCall = findCall(calls, "token_info");
    const holders = readHolderCall(holderCall);
    const chart = readChartCall(chartCall);
    const holderCount = chart.ok ? latestCount(chart.points) : null;
    return [
      top10Finding(holderCall, holders, holderCount),
      singleFinding(holderCall, holders),
      bucketFinding(holderCall, holders, holderCount),
      devFinding(holderCall, holders, infoCall),
      chartFinding(chartCall, chart, "spike"),
      chartFinding(chartCall, chart, "drop"),
    ];
  },
};

function top10Finding(
  call: EvidenceCall | undefined,
  holders: HolderRead,
  holderCount: number | null,
): Finding {
  const thresholds = {
    top10ShareElevatedPct: HOLDER_THRESHOLDS.top10ShareElevatedPct,
    top10ShareSeverePct: HOLDER_THRESHOLDS.top10ShareSeverePct,
  };
  if (!holders.ok || !call) return missingHolders("holders.top10", "Top 10 share", call);
  const top10 = bucketSum(holders.rows, 1, 10, holderCount);
  if (top10.status !== "known") {
    return makeFinding({
      id: "holders.top10",
      detectorId: DETECTOR_ID,
      status: "insufficient_data",
      severity: "info",
      title: "Top 10 share",
      explanation:
        "SEAL could not see ten ranked holders, and the holder count does not show that the token has fewer than ten holders. Top 10 share is insufficient data, not a clear.",
      citations: call ? [cite(call, "/data/attributes/holders")] : [],
      thresholds,
      observed: { holderCount },
    });
  }
  const observed = { top10SharePct: roundPct(top10.pct), holderCount };
  if (top10.pct >= HOLDER_THRESHOLDS.top10ShareSeverePct) {
    return makeFinding({
      id: "holders.top10",
      detectorId: DETECTOR_ID,
      status: "flag",
      severity: "high",
      title: "Top 10 share is severe",
      explanation: `The top 10 wallets hold ${roundPct(top10.pct)}% of supply. SEAL flags top 10 share at or above ${HOLDER_THRESHOLDS.top10ShareSeverePct}%.`,
      citations: [cite(call, "/data/attributes/holders")],
      thresholds,
      observed,
    });
  }
  if (top10.pct >= HOLDER_THRESHOLDS.top10ShareElevatedPct) {
    return makeFinding({
      id: "holders.top10",
      detectorId: DETECTOR_ID,
      status: "flag",
      severity: "medium",
      title: "Top 10 share is elevated",
      explanation: `The top 10 wallets hold ${roundPct(top10.pct)}% of supply. SEAL flags top 10 share at or above ${HOLDER_THRESHOLDS.top10ShareElevatedPct}% and below ${HOLDER_THRESHOLDS.top10ShareSeverePct}%.`,
      citations: [cite(call, "/data/attributes/holders")],
      thresholds,
      observed,
    });
  }
  return makeFinding({
    id: "holders.top10",
    detectorId: DETECTOR_ID,
    status: "clear",
    severity: "info",
    title: "Top 10 share",
    explanation: `The top 10 wallets hold ${roundPct(top10.pct)}% of supply, below SEAL's elevated threshold of ${HOLDER_THRESHOLDS.top10ShareElevatedPct}%.`,
    citations: [cite(call, "/data/attributes/holders")],
    thresholds,
    observed,
  });
}

function singleFinding(call: EvidenceCall | undefined, holders: HolderRead): Finding {
  const thresholds = {
    singleHolderDominancePct: HOLDER_THRESHOLDS.singleHolderDominancePct,
    singleHolderSeverePct: HOLDER_THRESHOLDS.singleHolderSeverePct,
  };
  if (!holders.ok || !call) return missingHolders("holders.single", "Single-holder dominance", call);
  const ranked = holders.rows.filter((row) => row.percentage !== null);
  const largest = ranked.reduce<HolderRow | undefined>((best, row) => {
    if (!best || (row.percentage ?? 0) > (best.percentage ?? 0)) return row;
    return best;
  }, undefined);
  if (!largest || largest.percentage === null) {
    return makeFinding({
      id: "holders.single",
      detectorId: DETECTOR_ID,
      status: "insufficient_data",
      severity: "info",
      title: "Single-holder dominance",
      explanation: "Top holders did not include a numeric percentage. SEAL marks single-holder dominance as insufficient data.",
      citations: call ? [cite(call, "/data/attributes/holders")] : [],
      thresholds,
    });
  }
  const citation = cite(call, `/data/attributes/holders/${largest.index}/percentage`);
  const observed = {
    largestHolderPct: roundPct(largest.percentage),
    largestHolder: largest.address,
  };
  if (largest.percentage >= HOLDER_THRESHOLDS.singleHolderSeverePct) {
    return makeFinding({
      id: "holders.single",
      detectorId: DETECTOR_ID,
      status: "flag",
      severity: "high",
      title: "One wallet dominates supply",
      explanation: `The largest holder has ${roundPct(largest.percentage)}% of supply. SEAL flags one wallet at or above ${HOLDER_THRESHOLDS.singleHolderSeverePct}%.`,
      citations: [citation],
      thresholds,
      observed,
    });
  }
  if (largest.percentage >= HOLDER_THRESHOLDS.singleHolderDominancePct) {
    return makeFinding({
      id: "holders.single",
      detectorId: DETECTOR_ID,
      status: "flag",
      severity: "medium",
      title: "One wallet holds a large share",
      explanation: `The largest holder has ${roundPct(largest.percentage)}% of supply. SEAL flags one wallet at or above ${HOLDER_THRESHOLDS.singleHolderDominancePct}% and below ${HOLDER_THRESHOLDS.singleHolderSeverePct}%.`,
      citations: [citation],
      thresholds,
      observed,
    });
  }
  return makeFinding({
    id: "holders.single",
    detectorId: DETECTOR_ID,
    status: "clear",
    severity: "info",
    title: "Single-holder dominance",
    explanation: `The largest holder has ${roundPct(largest.percentage)}% of supply, below SEAL's dominance threshold of ${HOLDER_THRESHOLDS.singleHolderDominancePct}%.`,
    citations: [citation],
    thresholds,
    observed,
  });
}

function bucketFinding(
  call: EvidenceCall | undefined,
  holders: HolderRead,
  holderCount: number | null,
): Finding {
  const thresholds = {
    top10ShareElevatedPct: HOLDER_THRESHOLDS.top10ShareElevatedPct,
    solanaTopHoldersCap: HOLDER_THRESHOLDS.solanaTopHoldersCap,
  };
  if (!holders.ok) return missingHolders("holders.buckets", "Holder distribution", call);
  const buckets: Record<BucketName, BucketValue> = {
    top_10: bucketSum(holders.rows, 1, 10, holderCount),
    "11_20": bucketSum(holders.rows, 11, 20, holderCount),
    "21_40": bucketSum(holders.rows, 21, 40, holderCount),
    rest: { status: "insufficient_data" },
  };
  if (
    buckets.top_10.status === "known" &&
    buckets["11_20"].status === "known" &&
    buckets["21_40"].status === "known"
  ) {
    const used = buckets.top_10.pct + buckets["11_20"].pct + buckets["21_40"].pct;
    buckets.rest = { status: "known", pct: Math.max(0, 100 - used) };
  }
  const known = (Object.keys(buckets) as BucketName[]).every((name) => buckets[name].status === "known");
  const observed: Record<string, string | number | null> = { holderCount };
  for (const name of Object.keys(buckets) as BucketName[]) {
    const bucket = buckets[name];
    observed[name] = bucket.status === "known" ? roundPct(bucket.pct) : null;
  }
  return makeFinding({
    id: "holders.buckets",
    detectorId: DETECTOR_ID,
    status: known ? "clear" : "insufficient_data",
    severity: "info",
    title: "Supply distribution",
    explanation: known
      ? `Solana distribution from the top-holder list: top 10 ${observed.top_10}%, ranks 11–20 ${observed["11_20"]}%, ranks 21–40 ${observed["21_40"]}%, rest ${observed.rest}%. Solana top holders are capped at ${HOLDER_THRESHOLDS.solanaTopHoldersCap}. The top-10 threshold flag is a separate finding.`
      : "SEAL could not fill every Solana distribution bucket (top 10, ranks 11–20, ranks 21–40, rest) from the captured holder list. Missing buckets are insufficient data, not zero.",
    citations: call ? [cite(call, "/data/attributes/holders")] : [],
    thresholds,
    observed,
  });
}

function devFinding(
  holderCall: EvidenceCall | undefined,
  holders: HolderRead,
  infoCall: EvidenceCall | undefined,
): Finding {
  const thresholds = {
    devHoldingElevatedPct: HOLDER_THRESHOLDS.devHoldingElevatedPct,
    devHoldingSeverePct: HOLDER_THRESHOLDS.devHoldingSeverePct,
  };
  const info = readDev(infoCall);
  if (!holders.ok && !info.known) {
    return makeFinding({
      id: "holders.dev",
      detectorId: DETECTOR_ID,
      status: "insufficient_data",
      severity: "info",
      title: "Developer holding",
      explanation:
        "SEAL could not identify a developer wallet in the top holders or in token info. Developer concentration is insufficient data, not a clear.",
      citations: holderCall ? [cite(holderCall, "/data/attributes/holders")] : [],
      thresholds,
    });
  }
  const matched =
    holders.ok && info.address
      ? holders.rows.find((row) => row.address === info.address && row.percentage !== null)
      : undefined;
  const citations: Citation[] = [];
  let pct: number | null = null;
  if (matched && holderCall && matched.percentage !== null) {
    pct = matched.percentage;
    citations.push(cite(holderCall, `/data/attributes/holders/${matched.index}/percentage`));
  }
  if (infoCall && info.pct !== null) {
    citations.push(cite(infoCall, "/data/attributes/developer_holding_percentage"));
    if (pct === null) pct = info.pct;
  }
  if (infoCall && info.address) {
    citations.push(cite(infoCall, "/data/attributes/developer_address"));
  }
  if (pct === null) {
    return makeFinding({
      id: "holders.dev",
      detectorId: DETECTOR_ID,
      status: "insufficient_data",
      severity: "info",
      title: "Developer holding",
      explanation: info.address
        ? "Token info names a developer address, but neither the top-holder list nor developer_holding_percentage gave a numeric share. SEAL marks developer concentration as insufficient data."
        : "No developer address or developer holding percentage was captured. SEAL marks developer concentration as insufficient data.",
      citations,
      thresholds,
      observed: { developerAddress: info.address },
    });
  }
  const observed = {
    developerHoldingPct: roundPct(pct),
    developerAddress: info.address,
    source: matched ? "top_holders" : "token_info",
  };
  const sourceNote = matched
    ? "The share is that wallet's row in the top-holder list."
    : "The developer was not in the captured top-holder list, so the share is Coingecko's developer_holding_percentage on token info.";
  if (pct >= HOLDER_THRESHOLDS.devHoldingSeverePct) {
    return makeFinding({
      id: "holders.dev",
      detectorId: DETECTOR_ID,
      status: "flag",
      severity: "high",
      title: "Developer holding is severe",
      explanation: `The developer wallet holds ${roundPct(pct)}% of supply. SEAL flags developer holding at or above ${HOLDER_THRESHOLDS.devHoldingSeverePct}%. ${sourceNote}`,
      citations,
      thresholds,
      observed,
    });
  }
  if (pct >= HOLDER_THRESHOLDS.devHoldingElevatedPct) {
    return makeFinding({
      id: "holders.dev",
      detectorId: DETECTOR_ID,
      status: "flag",
      severity: "medium",
      title: "Developer holding is elevated",
      explanation: `The developer wallet holds ${roundPct(pct)}% of supply. SEAL flags developer holding at or above ${HOLDER_THRESHOLDS.devHoldingElevatedPct}% and below ${HOLDER_THRESHOLDS.devHoldingSeverePct}%. ${sourceNote}`,
      citations,
      thresholds,
      observed,
    });
  }
  return makeFinding({
    id: "holders.dev",
    detectorId: DETECTOR_ID,
    status: "clear",
    severity: "info",
    title: "Developer holding",
    explanation: `The developer wallet holds ${roundPct(pct)}% of supply, below SEAL's elevated threshold of ${HOLDER_THRESHOLDS.devHoldingElevatedPct}%. ${sourceNote}`,
    citations,
    thresholds,
    observed,
  });
}

function chartFinding(
  call: EvidenceCall | undefined,
  chart: ChartRead,
  kind: "spike" | "drop",
): Finding {
  const id = kind === "spike" ? "holders.chart_spike" : "holders.chart_drop";
  const title = kind === "spike" ? "Holder-count spike" : "Holder-count drop";
  const thresholds: Record<string, number> =
    kind === "spike"
      ? {
          holderCountSpikeRatio: HOLDER_THRESHOLDS.holderCountSpikeRatio,
          holderCountSpikeSevereRatio: HOLDER_THRESHOLDS.holderCountSpikeSevereRatio,
          minChartPoints: HOLDER_THRESHOLDS.minChartPoints,
        }
      : {
          holderCountDropRatio: HOLDER_THRESHOLDS.holderCountDropRatio,
          holderCountDropSevereRatio: HOLDER_THRESHOLDS.holderCountDropSevereRatio,
          minChartPoints: HOLDER_THRESHOLDS.minChartPoints,
        };
  if (!call) {
    return makeFinding({
      id,
      detectorId: DETECTOR_ID,
      status: "insufficient_data",
      severity: "info",
      title,
      explanation: `No holders chart was captured. SEAL marks ${title.toLowerCase()} as insufficient data rather than clear.`,
      thresholds,
    });
  }
  if (!chart.ok) {
    return makeFinding({
      id,
      detectorId: DETECTOR_ID,
      status: "insufficient_data",
      severity: "info",
      title,
      explanation: `${chart.reason} SEAL marks ${title.toLowerCase()} as insufficient data rather than clear.`,
      citations: [cite(call, "/data/attributes/token_holders_list")],
      thresholds,
    });
  }
  if (chart.points.length < HOLDER_THRESHOLDS.minChartPoints) {
    return makeFinding({
      id,
      detectorId: DETECTOR_ID,
      status: "insufficient_data",
      severity: "info",
      title,
      explanation: `The holders chart has ${chart.points.length} point${chart.points.length === 1 ? "" : "s"}. SEAL needs at least ${HOLDER_THRESHOLDS.minChartPoints} before judging a ${kind}. Fewer points are insufficient data, not a clear chart.`,
      citations: [cite(call, "/data/attributes/token_holders_list")],
      thresholds,
      observed: { points: chart.points.length },
    });
  }
  const move = kind === "spike" ? largestIncrease(chart.points) : largestDecrease(chart.points);
  if (move === null) {
    return makeFinding({
      id,
      detectorId: DETECTOR_ID,
      status: "insufficient_data",
      severity: "info",
      title,
      explanation:
        "The holders chart had no adjacent pair with a positive starting count, so a ratio could not be computed. SEAL marks that insufficient data.",
      citations: [cite(call, "/data/attributes/token_holders_list")],
      thresholds,
      observed: { points: chart.points.length },
    });
  }
  const ratio = "increase" in move ? move.increase : move.decrease;
  const bar = kind === "spike" ? HOLDER_THRESHOLDS.holderCountSpikeRatio : HOLDER_THRESHOLDS.holderCountDropRatio;
  const severe =
    kind === "spike" ? HOLDER_THRESHOLDS.holderCountSpikeSevereRatio : HOLDER_THRESHOLDS.holderCountDropSevereRatio;
  const observed = {
    points: chart.points.length,
    ratio: roundPct(ratio * 100) / 100,
    fromCount: move.from,
    toCount: move.to,
  };
  if (ratio >= severe) {
    return makeFinding({
      id,
      detectorId: DETECTOR_ID,
      status: "flag",
      severity: "high",
      title: kind === "spike" ? "Holder count spiked" : "Holder count dropped",
      explanation:
        kind === "spike"
          ? `Holder count rose from ${move.from} to ${move.to}, a ${Math.round(ratio * 100)}% increase. SEAL flags an adjacent increase at or above ${severe * 100}%.`
          : `Holder count fell from ${move.from} to ${move.to}, a ${Math.round(ratio * 100)}% drop. SEAL flags an adjacent drop at or above ${severe * 100}%.`,
      citations: [cite(call, "/data/attributes/token_holders_list")],
      thresholds,
      observed,
    });
  }
  if (ratio >= bar) {
    return makeFinding({
      id,
      detectorId: DETECTOR_ID,
      status: "flag",
      severity: "medium",
      title: kind === "spike" ? "Holder count spiked" : "Holder count dropped",
      explanation:
        kind === "spike"
          ? `Holder count rose from ${move.from} to ${move.to}, a ${Math.round(ratio * 100)}% increase. SEAL flags an adjacent increase at or above ${bar * 100}% and below ${severe * 100}%.`
          : `Holder count fell from ${move.from} to ${move.to}, a ${Math.round(ratio * 100)}% drop. SEAL flags an adjacent drop at or above ${bar * 100}% and below ${severe * 100}%.`,
      citations: [cite(call, "/data/attributes/token_holders_list")],
      thresholds,
      observed,
    });
  }
  return makeFinding({
    id,
    detectorId: DETECTOR_ID,
    status: "clear",
    severity: "info",
    title,
    explanation:
      kind === "spike"
        ? `The largest adjacent holder-count increase was ${Math.round(ratio * 100)}%, below SEAL's spike threshold of ${bar * 100}%.`
        : `The largest adjacent holder-count drop was ${Math.round(ratio * 100)}%, below SEAL's drop threshold of ${bar * 100}%.`,
    citations: [cite(call, "/data/attributes/token_holders_list")],
    thresholds,
    observed,
  });
}

type HolderRead = { ok: true; rows: HolderRow[] } | { ok: false };
type ChartPoint = { time: number; count: number };
type ChartRead = { ok: true; points: ChartPoint[] } | { ok: false; reason: string };

function readHolderCall(call: EvidenceCall | undefined): HolderRead {
  if (!call) return { ok: false };
  const parsed = parseCallBody(call);
  if (!parsed.ok) return { ok: false };
  const list = readJsonPointer(parsed.value, "/data/attributes/holders");
  if (!list.found || !Array.isArray(list.value)) return { ok: false };
  const rows: HolderRow[] = list.value.map((entry, index) => {
    const record = entry && typeof entry === "object" ? (entry as Record<string, unknown>) : {};
    const rank = typeof record.rank === "number" && record.rank > 0 ? record.rank : index + 1;
    return {
      index,
      rank,
      address: typeof record.address === "string" ? record.address : null,
      percentage: parsePct(record.percentage),
    };
  });
  rows.sort((a, b) => a.rank - b.rank);
  return { ok: true, rows };
}

function readChartCall(call: EvidenceCall | undefined): ChartRead {
  if (!call) return { ok: false, reason: "No holders chart was captured." };
  const parsed = parseCallBody(call);
  if (!parsed.ok) return { ok: false, reason: parsed.reason };
  const list = readJsonPointer(parsed.value, "/data/attributes/token_holders_list");
  if (!list.found || !Array.isArray(list.value)) {
    return { ok: false, reason: "The holders chart did not include token_holders_list." };
  }
  const points: ChartPoint[] = [];
  for (const entry of list.value) {
    if (!Array.isArray(entry) || entry.length < 2) continue;
    const time = parseTime(entry[0]);
    const count = parseCount(entry[1]);
    if (time === null || count === null) continue;
    points.push({ time, count });
  }
  points.sort((a, b) => a.time - b.time);
  if (points.length === 0) {
    return { ok: false, reason: "The holders chart had no readable [timestamp, count] points." };
  }
  return { ok: true, points };
}

function readDev(call: EvidenceCall | undefined): { known: boolean; address: string | null; pct: number | null } {
  if (!call) return { known: false, address: null, pct: null };
  const parsed = parseCallBody(call);
  if (!parsed.ok) return { known: false, address: null, pct: null };
  const address = readJsonPointer(parsed.value, "/data/attributes/developer_address");
  const pct = readJsonPointer(parsed.value, "/data/attributes/developer_holding_percentage");
  const developerAddress = address.found && typeof address.value === "string" && address.value ? address.value : null;
  const developerPct = pct.found ? parsePct(pct.value) : null;
  return { known: developerAddress !== null || developerPct !== null, address: developerAddress, pct: developerPct };
}

function bucketSum(rows: HolderRow[], fromRank: number, toRank: number, holderCount: number | null): BucketValue {
  const inBand = rows.filter((row) => row.rank >= fromRank && row.rank <= toRank && row.percentage !== null);
  const width = toRank - fromRank + 1;
  if (inBand.length >= width) {
    return { status: "known", pct: inBand.reduce((sum, row) => sum + (row.percentage ?? 0), 0) };
  }
  const complete = holderCount !== null && holderCount <= rows.length;
  if (complete && (holderCount ?? 0) < fromRank) return { status: "known", pct: 0 };
  if (complete) {
    return { status: "known", pct: inBand.reduce((sum, row) => sum + (row.percentage ?? 0), 0) };
  }
  return { status: "insufficient_data" };
}

function latestCount(points: ChartPoint[]): number | null {
  return points.at(-1)?.count ?? null;
}

function largestIncrease(points: ChartPoint[]): { from: number; to: number; increase: number } | null {
  let best: { from: number; to: number; increase: number } | null = null;
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1];
    const next = points[i];
    if (!prev || !next || prev.count <= 0) continue;
    const increase = (next.count - prev.count) / prev.count;
    if (!best || increase > best.increase) best = { from: prev.count, to: next.count, increase };
  }
  return best && best.increase > 0 ? best : best && best.increase <= 0 ? { ...best, increase: 0 } : null;
}

function largestDecrease(points: ChartPoint[]): { from: number; to: number; decrease: number } | null {
  let best: { from: number; to: number; decrease: number } | null = null;
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1];
    const next = points[i];
    if (!prev || !next || prev.count <= 0) continue;
    const decrease = (prev.count - next.count) / prev.count;
    if (!best || decrease > best.decrease) best = { from: prev.count, to: next.count, decrease };
  }
  return best ? { ...best, decrease: Math.max(0, best.decrease) } : null;
}

function missingHolders(id: string, title: string, call: EvidenceCall | undefined): Finding {
  return makeFinding({
    id,
    detectorId: DETECTOR_ID,
    status: "insufficient_data",
    severity: "info",
    title,
    explanation: call
      ? "The top-holder response could not be read. SEAL marks this insufficient data rather than clear."
      : "No top-holder call was captured. SEAL marks this insufficient data rather than clear.",
    citations: call ? [cite(call, "")] : [],
  });
}

function parsePct(value: unknown): number | null {
  const numeric = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN;
  if (!Number.isFinite(numeric) || numeric < 0) return null;
  return numeric;
}

function parseCount(value: unknown): number | null {
  const numeric = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN;
  if (!Number.isFinite(numeric) || numeric < 0) return null;
  return numeric;
}

function parseTime(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value > 1e12 ? value : value * 1000;
  if (typeof value !== "string" || value.trim() === "") return null;
  if (/^\d{13}$/.test(value)) return Number(value);
  if (/^\d{10}$/.test(value)) return Number(value) * 1000;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : parsed;
}

function roundPct(value: number): number {
  return Math.round(value * 100) / 100;
}
