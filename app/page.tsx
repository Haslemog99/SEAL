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
          Authority and holder checks.
          <br />
          Wash trades and attestation later.
        </p>
      </header>
      <main>
        <p className="lede">
          Paste a Solana token mint. SEAL captures CoinGecko&apos;s token info, top holders, and holder
          chart, then writes findings for authority, Coingecko&apos;s GT Score, and holder concentration.
          Each finding cites the stored response. The rollup score is SEAL&apos;s, not GT Score.
        </p>
        <CaptureForm />
      </main>
      <SiteFooter />
    </div>
  );
}
