"use client";

import { useEffect, useId, useRef, useState } from "react";

type Citation = {
  captureId: string;
  endpoint: string;
  bodySha256: string;
  jsonPointer: string;
};

type Finding = {
  id: string;
  detectorId: string;
  status: "flag" | "clear" | "insufficient_data";
  severity: string;
  title: string;
  explanation: string;
  citations: Citation[];
  thresholds: Record<string, number>;
  observed: Record<string, string | number | null>;
};

type Verdict = {
  label: string;
  score: number | null;
  band: string;
  headline: string;
  disclaimer: string;
  coverage: string;
};

type CapturedCall = {
  id: string;
  endpoint: string;
  rawBody: string;
  bodySha256: string;
  httpStatus: number;
};

const DETECTOR_TITLES: Record<string, string> = {
  authority_coingecko: "Authority and Coingecko risk",
  holder_concentration: "Holder and developer concentration",
};

export function FindingsPanel({
  analysis,
  calls,
  sample,
  notice,
}: {
  analysis: unknown;
  calls: unknown;
  sample: boolean;
  notice: string | null;
}) {
  const parsed = readAnalysis(analysis);
  const captured = readCalls(calls);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [open, setOpen] = useState<{ citation: Citation; call: CapturedCall | undefined } | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
  }, [open]);

  if (!parsed) return null;

  function showCitation(citation: Citation) {
    setOpen({ citation, call: captured.find((call) => call.id === citation.captureId) });
  }

  const groups = groupFindings(parsed.findings);

  return (
    <div className="findings">
      {sample && notice ? <p className="sample-banner">{notice}</p> : null}
      <section className="verdict" aria-label="SEAL verdict">
        <p className="eyebrow">SEAL verdict · ours</p>
        <p className="verdict-score">
          {parsed.verdict.score === null ? "—" : parsed.verdict.score}
          <span>/100</span>
        </p>
        <p className="verdict-headline">{parsed.verdict.headline}</p>
        <p className="status">
          Band: {parsed.verdict.band.replaceAll("_", " ")}. Coverage: authority and holders only. This is
          not Coingecko&apos;s GT Score.
        </p>
        <p className="status">{parsed.verdict.disclaimer}</p>
      </section>
      {groups.map((group) => (
        <section key={group.id} aria-labelledby={`detector-${group.id}`}>
          <h3 id={`detector-${group.id}`}>{DETECTOR_TITLES[group.id] ?? group.id}</h3>
          {group.findings.map((finding) => (
            <article key={finding.id} className={`finding finding-${finding.status}`}>
              <header>
                <h4>{finding.title}</h4>
                <p className={`badge badge-${finding.status}`}>
                  {statusLabel(finding.status)}
                  {finding.status === "flag" ? ` · ${finding.severity}` : ""}
                </p>
              </header>
              <p>{finding.explanation}</p>
              {Object.keys(finding.thresholds).length > 0 ? (
                <p className="thresholds">
                  Thresholds:{" "}
                  {Object.entries(finding.thresholds)
                    .map(([key, value]) => `${key} ${value}`)
                    .join(" · ")}
                </p>
              ) : null}
              {finding.citations.length > 0 ? (
                <div className="actions">
                  {finding.citations.map((citation) => (
                    <button
                      key={`${finding.id}-${citation.jsonPointer}-${citation.captureId}`}
                      type="button"
                      className="secondary"
                      onClick={() => showCitation(citation)}
                    >
                      View {citation.endpoint.split("/").at(-1) ?? "response"}
                      {citation.jsonPointer ? ` ${citation.jsonPointer}` : ""}
                    </button>
                  ))}
                </div>
              ) : null}
            </article>
          ))}
        </section>
      ))}
      <dialog ref={dialogRef} aria-labelledby={titleId} onClose={() => setOpen(null)}>
        <h3 id={titleId}>Captured response</h3>
        {open ? (
          <>
            <p className="status">
              {open.citation.endpoint}
              <br />
              Capture {open.citation.captureId}
              <br />
              SHA-256 {open.citation.bodySha256}
              <br />
              JSON pointer {open.citation.jsonPointer === "" ? "(whole body)" : open.citation.jsonPointer}
            </p>
            <pre tabIndex={0}>{open.call ? pretty(open.call.rawBody) : "That capture is not in this response."}</pre>
          </>
        ) : null}
        <form method="dialog">
          <button type="submit">Close</button>
        </form>
      </dialog>
    </div>
  );
}

function statusLabel(status: Finding["status"]): string {
  if (status === "insufficient_data") return "insufficient data";
  return status;
}

function groupFindings(findings: Finding[]): Array<{ id: string; findings: Finding[] }> {
  const groups: Array<{ id: string; findings: Finding[] }> = [];
  for (const finding of findings) {
    const existing = groups.find((group) => group.id === finding.detectorId);
    if (existing) existing.findings.push(finding);
    else groups.push({ id: finding.detectorId, findings: [finding] });
  }
  return groups;
}

function pretty(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw) as unknown, null, 2);
  } catch {
    return raw;
  }
}

function readAnalysis(value: unknown): { findings: Finding[]; verdict: Verdict } | null {
  if (!value || typeof value !== "object") return null;
  const record = value as { findings?: unknown; verdict?: unknown };
  if (!Array.isArray(record.findings) || !record.verdict || typeof record.verdict !== "object") return null;
  const verdict = record.verdict as Partial<Verdict>;
  if (verdict.label !== "SEAL" || typeof verdict.headline !== "string" || typeof verdict.disclaimer !== "string") {
    return null;
  }
  const findings = record.findings.filter(isFinding);
  return {
    findings,
    verdict: {
      label: "SEAL",
      score: typeof verdict.score === "number" ? verdict.score : null,
      band: typeof verdict.band === "string" ? verdict.band : "incomplete",
      headline: verdict.headline,
      disclaimer: verdict.disclaimer,
      coverage: typeof verdict.coverage === "string" ? verdict.coverage : "",
    },
  };
}

function isFinding(value: unknown): value is Finding {
  if (!value || typeof value !== "object") return false;
  const record = value as Partial<Finding>;
  return (
    typeof record.id === "string" &&
    typeof record.detectorId === "string" &&
    (record.status === "flag" || record.status === "clear" || record.status === "insufficient_data") &&
    typeof record.severity === "string" &&
    typeof record.title === "string" &&
    typeof record.explanation === "string" &&
    Array.isArray(record.citations) &&
    !!record.thresholds &&
    typeof record.thresholds === "object" &&
    !!record.observed &&
    typeof record.observed === "object"
  );
}

function readCalls(value: unknown): CapturedCall[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isCall);
}

function isCall(value: unknown): value is CapturedCall {
  if (!value || typeof value !== "object") return false;
  const record = value as Partial<CapturedCall>;
  return (
    typeof record.id === "string" &&
    typeof record.endpoint === "string" &&
    typeof record.rawBody === "string" &&
    typeof record.bodySha256 === "string" &&
    typeof record.httpStatus === "number"
  );
}
