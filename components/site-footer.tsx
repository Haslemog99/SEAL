export function SiteFooter() {
  return (
    <footer className="footnote">
      <p>
        Data provided by{" "}
        <a href="https://www.coingecko.com/en/api?utm_source=seal&utm_medium=referral">Coingecko</a>.
        On-chain data provided by{" "}
        <a href="https://www.geckoterminal.com/?utm_source=seal&utm_medium=referral">GeckoTerminal</a>.
        Powered by Coingecko API.
      </p>
      <p>
        Not financial advice. SEAL scores are ours. GT Score is Coingecko&apos;s GeckoTerminal score,
        not a SEAL score.
      </p>
    </footer>
  );
}
