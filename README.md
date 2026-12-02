# blockchainiq-bankr-skills

Three [Bankr skills](https://docs.bankr.bot/docs/skills/overview) for [Blockchain IQ](https://www.blockchainiq.co/agents)'s pay-per-call crypto data API. No account or API key: each call is paid in USDC on Base with [x402](https://x402.org). Built for the Blockchain IQ Happy Holidays Build Contest, **Bankr skills package** slot.

| skill | price | what it does |
|---|---|---|
| [`blockchainiq-market-brief`](blockchainiq-market-brief/SKILL.md) | $0.01 | BTC/ETH/SOL/XRP prices and moves, events in the next 48h, risk flags |
| [`blockchainiq-event-risk`](blockchainiq-event-risk/SKILL.md) | $0.05 | US data releases, FOMC/ECB/BoJ decisions, Treasury auctions, crypto and regulatory milestones, with sources |
| [`blockchainiq-pretrade-gate`](blockchainiq-pretrade-gate/SKILL.md) | $0.06 | both calls reduced to `go` / `caution` / `hold` with reasons, to run before any swap or transfer |

The gate's rules: `hold` for a top-importance event (CPI, jobs, FOMC) within 24h or two within 48h; `caution` for one within 72h, any Blockchain IQ risk flag, or an 8%+ 24h / 20%+ 7d move; otherwise `go`. Event times are US Eastern and converted with DST handled. Data only, not investment advice.

## Install into a Bankr agent

```
install the blockchainiq-pretrade-gate skill from https://github.com/astra-tc/blockchainiq-bankr-skills/tree/main/blockchainiq-pretrade-gate
install the blockchainiq-market-brief skill from https://github.com/astra-tc/blockchainiq-bankr-skills/tree/main/blockchainiq-market-brief
install the blockchainiq-event-risk skill from https://github.com/astra-tc/blockchainiq-bankr-skills/tree/main/blockchainiq-event-risk
```

Each folder has `SKILL.md`, `catalog.json` (slug equals the folder name, install type `bankr`) and `scripts/`. Every skill folder is self-contained: `scripts/lib.mjs` is the same file in all three (a test enforces it).

## Two ways to pay

Set one environment variable, no code changes:

| env var | who pays | settlement in the output |
|---|---|---|
| `BANKR_API_KEY` (read-write key, Wallet API enabled) | the Bankr wallet, through `POST /wallet/x402-pay` with `maxPaymentUsd` set to the cap | `{ amountUsd, network, payTo }` (Bankr does not return the tx hash) |
| `X402_PRIVATE_KEY` (a Base key with a few cents of USDC, no ETH needed) | that key, gasless EIP-3009 via `@x402/fetch` | `{ transaction, payer, network }` with the Base tx hash |

`X402_MAX_PER_CALL` (default `0.05` USD) refuses any quote above the cap before anything is paid or signed. In Bankr mode the script uses plain `fetch` and needs no packages; local-key mode needs `@x402/fetch`, `@x402/evm` and `viem`, which the SKILL.md metadata pins under `requires.packages`.

## Clone and run

```bash
git clone https://github.com/astra-tc/blockchainiq-bankr-skills && cd blockchainiq-bankr-skills
npm install
npm test                                        # offline: mock x402 server and mock Bankr API
X402_PRIVATE_KEY=0x... npm run example          # one real pre-trade check, $0.06 USDC on Base
X402_PRIVATE_KEY=0x... node blockchainiq-market-brief/scripts/brief.mjs
X402_PRIVATE_KEY=0x... node blockchainiq-event-risk/scripts/event-risk.mjs --days 7 --min-importance 2
```

## Verified live runs (2 Dec 2026)

Payer `0x1A7Dc2677391D49FB3001AD5a1aa89A573c9b865`, local-key mode. Output files are in [`live/`](live).

- `blockchainiq-market-brief`, $0.01: [`0xc763622b3be1816e049572902779f006a96c82fe18c520e6e6e528b144b976bb`](https://basescan.org/tx/0xc763622b3be1816e049572902779f006a96c82fe18c520e6e6e528b144b976bb)
- `blockchainiq-pretrade-gate`, brief $0.01: [`0x23dd0ef54078a4e24dba02c54f72efb80f9b9dc32989000cf2703891e3381fe8`](https://basescan.org/tx/0x23dd0ef54078a4e24dba02c54f72efb80f9b9dc32989000cf2703891e3381fe8)
- `blockchainiq-pretrade-gate`, event-risk $0.05: [`0xa1ac0b24af37b9adbc2a57c4af3f0d5784e67cce34df288830c5a2ca8d2abf84`](https://basescan.org/tx/0xa1ac0b24af37b9adbc2a57c4af3f0d5784e67cce34df288830c5a2ca8d2abf84)

Bankr mode (`BANKR_API_KEY`) is covered by tests against a mock of the documented `/wallet/x402-pay` API; it has not been run against a live Bankr key.

## Tests

`npm test` checks the Bankr format (frontmatter, `catalog.json` slug and install form, file size limits, pinned packages), the gate logic, both payment modes (including an over-cap quote refused with nothing signed), and the CLI error path.

## License

MIT. Market data only, not investment advice. Not affiliated with Blockchain IQ or Bankr.
