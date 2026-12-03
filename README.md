# SEAL

Point-in-time, verifiable token-risk evidence packs for Solana listing and compliance desks.

A reviewer pastes a token mint. SEAL calls CoinGecko's onchain API from the server, stores each raw response, and hashes that body. Detectors 1 and 2 turn those captures into cited findings. Wash-trade heuristics, liquidity timeline, and Solana attestation are later milestones.

The rollup number is a SEAL score. GT Score is CoinGecko's GeckoTerminal score.

## What it is

SEAL is an entry for the CoinGecko x Superteam Long Tail hackathon (Analytics, Data & Media). The product goal is a cited evidence pack for one mint at one time:

1. Mint and freeze authority, plus CoinGecko's GT Score breakdown and honeypot flag.
2. Holder and developer concentration.
3. Wash-style trade heuristics, reported as flags with false-positive caveats.
4. Liquidity add and remove events for a pool.

Each finding cites the exact API call that produced it. Detectors 1 and 2 run now. Detectors 3 and 4 do not.

## Setup

Requirements: Node.js 22 or newer.

```bash
git clone https://github.com/Haslemog99/SEAL.git
cd SEAL
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000. Paste a Solana mint and choose **Run checks**. That hits `POST /api/demo`. `GET /api/health` reports whether a key is configured. It never returns the key.

The app runs with `COINGECKO_PRO_API_KEY` empty. Health shows the key as not configured, and **Run checks** returns HTTP 503 with an empty capture. No request is sent to CoinGecko. **Preview sample findings** runs the same detectors on recorded fixtures and labels the result as a sample.

To call CoinGecko, put a Pro key in `.env.local` and restart `npm run dev`. Next.js reads `.env.local` on the server only.

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

## Environment variables

| Name | Required | Purpose |
| --- | --- | --- |
| `COINGECKO_PRO_API_KEY` | For live calls | Server-only Pro key. Sent as the `x-cg-pro-api-key` header. Never `NEXT_PUBLIC_`. |
| `COINGECKO_RATE_LIMIT_RPM` | No | In-process cap. Default `450`. Maximum `500` (Analyst plan). |
| `COINGECKO_CACHE_TTL_MS` | No | How long a successful response is reused. Default `30000`. Maximum `120000`. |

See `.env.example`. Do not commit `.env.local`.

## How Coingecko API is used

All CoinGecko traffic is server-side. The browser talks only to SEAL routes. The Pro base URL is `https://pro-api.coingecko.com/api/v3`. The onchain network id is `solana`.

The proxy is an allowlist, not an open forwarder. These paths were checked against the CoinGecko docs on 3 Dec 2026:

| Detector need | Method | Path |
| --- | --- | --- |
| Token info, GT Score, mint/freeze, honeypot | `getTokenInfo` | `/onchain/networks/solana/tokens/{address}/info` |
| Top holders | `getTopHolders` | `/onchain/networks/solana/tokens/{address}/top_holders` |
| Holder history | `getHoldersChart` | `/onchain/networks/solana/tokens/{token_address}/holders_chart` |
| Trades in a time window | `getTradesRange` | `/onchain/networks/solana/tokens/{token_address}/trades/range` |
| Top traders | `getTopTraders` | `/onchain/networks/solana/tokens/{token_address}/top_traders` |
| Wallet PnL | `getWalletPnl` | `/onchain/wallets/{address}/pnl?networks=solana` |
| Pools for a mint | `getTokenPools` | `/onchain/networks/solana/tokens/{token_address}/pools` |
| LP add/remove | `getPoolLiquidityEvents` | `/onchain/networks/solana/pools/{pool_address}/liquidity_events` |

`POST /api/demo` runs the four calls that need only a mint: token info, top holders (`holders=40`, the Solana cap), holders chart (`days=30`), and pools. Trades, top traders, wallet PnL, and liquidity events have their own routes because they need a time window, a wallet, or a pool. The demo then runs detectors 1 and 2 on the captured calls.

## Detectors

Findings share one shape: `id`, `detectorId`, `status` (`flag`, `clear`, or `insufficient_data`), `severity`, plain-English `explanation`, `thresholds`, `observed`, and `citations`. A citation is the capture id, endpoint, body SHA-256, and an RFC 6901 JSON pointer into that body. Missing or beta-gap data is `insufficient_data`. It is not a clear.

The SEAL verdict is a stub over those findings. Penalties are 40 / 25 / 12 / 5 for critical / high / medium / low flags. Any insufficient check keeps the band at `incomplete`. Detectors 3 and 4 are not included. The verdict is labelled `SEAL` and the disclaimer says it is not Coingecko's GT Score.

### Authority and Coingecko risk

Reads `/tokens/{address}/info`.

| Check | Flag | Otherwise |
| --- | --- | --- |
| `mint_authority` / `freeze_authority` | High when the value is an address | Clear when Coingecko says `no`. Null, empty, or missing is insufficient data. |
| `is_honeypot` | Critical when `true` | Clear when `false`. `unknown` or anything else is insufficient data. |
| Coingecko GT Score | High at or below 40. Medium at or below 60. | Clear above 60. The copy always says the score is Coingecko's, not SEAL's. |
| GT Score component (`pool`, `transaction`, `creation`, `info`, `holders`) | Medium at or below 40 | Clear above 40. A missing component is insufficient data. |

### Holder and developer concentration

Reads `/top_holders` (Solana cap 40; buckets `top_10`, `11_20`, `21_40`, `rest`) and `/holders_chart`. Developer identity can also come from `developer_address` on the token-info capture when that call is in the same run. The share prefers the matching top-holder row.

| Check | Threshold |
| --- | --- |
| Top 10 share | Medium at or above 40% of supply. High at or above 70%. |
| Single holder | Medium at or above 20%. High at or above 40%. |
| Developer holding | Medium at or above 10%. High at or above 25%. |
| Holder-count spike | Medium at or above a 50% adjacent increase. High at or above a 100% increase. |
| Holder-count drop | Medium at or above a 30% adjacent drop. High at or above a 50% drop. |
| Chart length | Fewer than 3 readable points is insufficient data. |
| Distribution buckets | A bucket that the captured list cannot fill is insufficient data, not zero. `rest` is `100` minus the three known buckets. |

These numbers are SEAL policy. They are not CoinGecko fields.

Every proxied response is passed through `lib/evidence/capture.ts`. The record stores the operation, path, path params, query params, timestamps, HTTP status, the raw body, and the SHA-256 of that body. `buildEvidencePack` hashes the citation fields into `packSha256`. `verifyEvidencePack` recomputes those hashes. Volatile fields (`id`, `servedAt`, `durationMs`, `cacheHit`) are not part of the pack hash.

A small in-process rate limiter and a short TTL cache sit in front of CoinGecko. They are per server instance. Successful bodies are cached; errors are not. Cache hits keep the original upstream timestamp and body hash, and set `cacheHit: true`.

HTTP errors:

- Missing key: `503` `MISSING_API_KEY`. Nothing is sent upstream.
- `401`: CoinGecko rejected the key.
- `404`: CoinGecko has no data for that address.
- `429`: CoinGecko's limit, or SEAL's own limiter. `Retry-After` is forwarded when CoinGecko sends a numeric one.
- `400`: the query was rejected, or SEAL rejected the input before calling.

If the raw body contains the server key, SEAL replaces it with `[redacted]` before hashing. The stored hash is then of the redacted text (`redacted: true`).

### Known API constraints

These matter before the detector milestones:

- GT Score, `mint_authority`, `freeze_authority`, and `is_honeypot` are on **token info** (`/info`), not on token market data (`/onchain/networks/solana/tokens/{address}`). Market data is not proxied yet.
- `is_honeypot` is `true`, `false`, or `"unknown"`. Megafilter `checks=no_honeypot` is unsupported on Solana, so do not use megafilter for this.
- Top holders is beta. Solana returns at most 40 holders. Distribution keys on Solana are `top_10`, `11_20`, `21_40`, and `rest`.
- Holders chart `days` is `7`, `30`, or `max`.
- Trades range requires `from` and `to`. The window is at most 30 days, both ends inclusive, and neither end may be in the future. Paginate with `cursor`.
- Top traders is beta, only covers tokens created after 1 Sep 2023, and does not support stablecoins or wrapped native tokens such as wSOL.
- Wallet PnL is `/onchain/wallets/{address}/pnl`, not under `/onchain/networks/solana`. `networks` is required. SEAL always sends `solana`.
- Liquidity events on Solana currently cover PumpSwap and Meteora DAMM v2. Other pools return HTTP 400. History starts in May 2026. An empty `data` array is HTTP 200, not 404. Amounts are positive; `kind` is `add` or `remove`.
- The local rate limiter does not coordinate across Vercel instances. The upstream `429` path is still handled.

## How Solana is used

This milestone uses Solana as the subject of the evidence, not as a place we write yet.

- Every onchain call uses network id `solana`.
- Mints, pools, and wallets must be 32-byte base58 addresses before a request is sent.
- The evidence pack subject is `{ network: "solana", mint }`.

Planned, not built:

- Solana Attestation Service (`@solana/attestation`) with a SEAL schema: mint, observed time, evidence hash, verdict, headline fields, and a new nonce per snapshot.
- A memo-program fallback when attestation is unavailable.
- Wallet connect.
- A T0 versus T1 diff.
- A verify page that re-hashes a pack (`verifyEvidencePack` is the server-side seed).
- Optional ML-DSA (FIPS 204) signatures.
- PDF and JSON listing-memo export.

## Attribution

Public CoinGecko and GeckoTerminal data is attributed in the page footer and next to captured results, following the [CoinGecko attribution guide](https://brand.coingecko.com/resources/attribution-guide):

- "Data provided by Coingecko" linking to https://www.coingecko.com/en/api
- "On-chain data provided by GeckoTerminal" linking to https://www.geckoterminal.com
- "Powered by Coingecko API"

SEAL does not claim a partnership, endorsement, or collaboration with CoinGecko.

## Disclaimer

Not financial advice. SEAL scores are ours. GT Score is CoinGecko's GeckoTerminal score, not a SEAL score. Token metadata from CoinGecko is unvetted unless the token is GT Verified or reviewed by CoinGecko. Wash-trade flags, once they exist, will be heuristics with false positives.

## Deploy to Vercel

The app is a Next.js project. Vercel detects the framework. No Edge runtime is used.

1. Import this GitHub repository in the Vercel dashboard.
2. Framework preset: Next.js. Build command: `npm run build`. Install command: `npm install`.
3. Open **Settings → Environment Variables**.
4. Add `COINGECKO_PRO_API_KEY` for Production, Preview, and Development. Paste the Pro key as the value. Do not prefix it with `NEXT_PUBLIC_`.
5. Optionally set `COINGECKO_RATE_LIMIT_RPM` and `COINGECKO_CACHE_TTL_MS`.
6. Deploy. A build with the variable unset still succeeds. Runtime calls then return the not-configured state until the variable is present and the deployment is redeployed.

The key stays in Vercel's environment. It is not part of the client bundle, and the health route only reports a boolean.

## License

MIT. See [LICENSE](LICENSE).
