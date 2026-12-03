import { CaptureForm } from "@/components/capture-form";
import { SiteFooter } from "@/components/site-footer";

export default function HomePage() {
  return (
    <div className="page">
      <header className="masthead">
        <div className="mark">
          <div className="seal" aria-hidden="true">
            SEAL
          </div>
          <div>
            <h1>SEAL</h1>
            <p className="eyebrow">Solana evidence for listing desks</p>
          </div>
        </div>
        <p className="milestone">
          Milestone 1 · capture only.
          <br />
          Detectors and attestation later.
        </p>
      </header>
      <main>
        <p className="lede">
          Paste a Solana token mint. SEAL asks CoinGecko for token info, holders, a holder chart, and
          pools, then stores each raw response with the endpoint, parameters, time, HTTP status, and a
          SHA-256 of the body.
        </p>
        <CaptureForm />
      </main>
      <SiteFooter />
    </div>
  );
}
