"use client";

import { useEffect, useId, useState, type FormEvent } from "react";

import { FindingsPanel } from "@/components/findings-panel";
import { EXAMPLE_SOLANA_MINT, isSolanaAddress } from "@/lib/solana/address";

type HealthPayload = {
  ok?: boolean;
  coingecko?: {
    configured?: boolean;
    network?: string;
    rateLimitRpm?: number;
  };
  error?: { message?: string };
};

type Preview = {
  name: string | null;
  symbol: string | null;
  coingeckoGtScore: number | null;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  honeypot: boolean | "unknown" | null;
};

type DemoPayload = {
  error?: { code?: string; message?: string };
  preview?: Preview | null;
  calls?: unknown[];
  pack?: { packSha256?: string } | null;
  errors?: Array<{ code?: string; message?: string }>;
  sample?: boolean;
  notice?: string | null;
  analysis?: unknown;
};

export function CaptureForm() {
  const mintId = useId();
  const [mint, setMint] = useState(EXAMPLE_SOLANA_MINT);
  const [health, setHealth] = useState<HealthPayload | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [resultStatus, setResultStatus] = useState<number | null>(null);
  const [result, setResult] = useState<unknown>(null);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/health", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const payload = (await response.json()) as HealthPayload;
        setHealth(payload);
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setHealthError("Health check failed.");
      });
    return () => controller.abort();
  }, []);

  async function run(sample: boolean) {
    setFormError(null);
    setResult(null);
    setResultStatus(null);
    const trimmed = mint.trim();
    if (!isSolanaAddress(trimmed)) {
      setFormError("Enter a Solana mint address (base58, 32 bytes).");
      return;
    }
    setPending(true);
    try {
      const response = await fetch("/api/demo", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mint: trimmed, sample }),
      });
      const payload = (await response.json()) as unknown;
      setResultStatus(response.status);
      setResult(payload);
    } catch {
      setFormError("The demo request failed before a response arrived.");
    } finally {
      setPending(false);
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(false);
  }

  const configured = health?.coingecko?.configured === true;
  const demo = isDemoPayload(result) ? result : null;
  const preview = demo?.preview ?? null;

  return (
    <section className="panel" aria-labelledby="capture-heading">
      <h2 id="capture-heading">Capture a mint</h2>
      <p className="status" role="status">
        {healthError ? (
          healthError
        ) : health ? (
          <>
            Health:{" "}
            <strong className={configured ? "ok" : "warn"}>
              {configured ? "CoinGecko key configured" : "CoinGecko key not configured"}
            </strong>
            {" · "}
            network {health.coingecko?.network ?? "solana"}
            {typeof health.coingecko?.rateLimitRpm === "number"
              ? ` · server limit ${health.coingecko.rateLimitRpm} rpm`
              : ""}
          </>
        ) : (
          "Checking /api/health…"
        )}
      </p>
      <form onSubmit={onSubmit}>
        <label htmlFor={mintId}>Solana mint</label>
        <input
          id={mintId}
          name="mint"
          value={mint}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => setMint(event.target.value)}
        />
        <div className="actions">
          <button type="submit" disabled={pending}>
            {pending ? "Running…" : "Run checks"}
          </button>
          <button type="button" className="secondary" disabled={pending} onClick={() => void run(true)}>
            Preview sample findings
          </button>
          <button
            type="button"
            className="secondary"
            onClick={() => setMint(EXAMPLE_SOLANA_MINT)}
          >
            Use USDC sample
          </button>
        </div>
      </form>
      {formError ? (
        <p className="warn" role="alert">
          {formError}
        </p>
      ) : null}
      {demo?.error?.message ? (
        <p className="warn" role="alert">
          {demo.error.message}
        </p>
      ) : null}
      {demo?.errors?.map((item, index) =>
        item.message ? (
          <p className="warn" role="alert" key={`${item.code ?? "error"}-${index}`}>
            {item.message}
          </p>
        ) : null,
      )}
      {resultStatus !== null ? <p className="status">Response HTTP {resultStatus}.</p> : null}
      {demo?.analysis ? (
        <FindingsPanel
          analysis={demo.analysis}
          calls={demo.calls}
          sample={demo.sample === true}
          notice={demo.notice ?? null}
        />
      ) : null}
      {preview ? (
        <dl className="preview">
          <dt>Token</dt>
          <dd>
            {preview.name ?? "Unknown"} ({preview.symbol ?? "—"})
          </dd>
          <dt>GT Score</dt>
          <dd>
            {preview.coingeckoGtScore ?? "—"} — Coingecko&apos;s GeckoTerminal score, not a SEAL score
          </dd>
          <dt>Mint authority</dt>
          <dd>{preview.mintAuthority ?? "—"}</dd>
          <dt>Freeze authority</dt>
          <dd>{preview.freezeAuthority ?? "—"}</dd>
          <dt>Honeypot</dt>
          <dd>{preview.honeypot === null ? "—" : String(preview.honeypot)} (Coingecko)</dd>
        </dl>
      ) : null}
      {result !== null ? (
        <>
          <p className="attribution">
            Data provided by{" "}
            <a href="https://www.coingecko.com/en/api?utm_source=seal&utm_medium=referral">Coingecko</a>
            . Powered by Coingecko API.
          </p>
          <details>
            <summary>Raw captured response</summary>
            <pre tabIndex={0}>{JSON.stringify(result, null, 2)}</pre>
          </details>
        </>
      ) : (
        <p className="status">
          No calls captured yet. Without a server key, the demo returns an empty capture and does not
          contact CoinGecko.
        </p>
      )}
    </section>
  );
}

function isDemoPayload(value: unknown): value is DemoPayload {
  return typeof value === "object" && value !== null;
}
