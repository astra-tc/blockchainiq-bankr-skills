---
name: blockchainiq-event-risk
description: "Buy Blockchain IQ's event-risk calendar over x402 for five cents of USDC on Base: scheduled market-moving events for the next N days (US data releases such as CPI and jobs, FOMC/ECB/BoJ decisions, Treasury auctions, crypto and regulatory milestones) with importance 1-3 and official sources. Use before a trade, rebalance or large transfer, or when the user asks what is on the calendar."
tags: [x402, market-data, blockchain-iq, risk]
version: 1
metadata:
  {
    "clawdbot":
      {
        "emoji": "🗓️",
        "homepage": "https://github.com/astra-tc/blockchainiq-bankr-skills",
        "requires": { "bins": ["node"], "packages": ["@x402/fetch@2.33.0", "@x402/evm@2.33.0", "viem@2.58.8"] },
      },
  }
---

# Blockchain IQ event risk

Pay-per-call event calendar from [Blockchain IQ](https://www.blockchainiq.co/agents), paid in USDC on Base with [x402](https://x402.org). No account or API key. **Price: $0.05 per call.**

## What you get

`{ from, days, events, highImportance }`, where each event has `id`, `date`, `time` (US Eastern `HH:MM` or null), `category` (Macro, Monetary, Treasury, Regulatory, Crypto), `region`, `title`, `importance` (1-3), `firm`, `source`, `sourceUrl`.

## How to run

```bash
node scripts/event-risk.mjs --days 7 --min-importance 2
```

`--days` is 1-90 (default 7). `--min-importance` is 1, 2 or 3 (default 1 = everything). Output is one JSON object `{ data, settlement, via }`; errors print `error: ...` and exit 1.

Payment is chosen from the environment:

| env var | who pays | settlement in the output |
|---|---|---|
| `BANKR_API_KEY` (read-write key, Wallet API enabled) | the Bankr wallet, via `POST /wallet/x402-pay` | `{ amountUsd, network, payTo }` |
| `X402_PRIVATE_KEY` (a Base key with a few cents of USDC, no ETH needed) | that key, gasless EIP-3009 | `{ transaction, payer, network }` with the Base tx hash |

`X402_MAX_PER_CALL` (default `0.05`) refuses any quote above that many dollars before anything is paid.

## Rules for the agent

1. Event times are **US Eastern**. Convert to the user's time zone before showing them.
2. Lead with `importance: 3` events (CPI, jobs, FOMC) and say how many hours away they are.
3. Quote `source` or `sourceUrl` for any date you state.
4. One call covers up to 90 days; do not buy it again for the same decision.
5. If the call fails with HTTP 402 or a price-cap error, do not raise the cap on your own; ask the user.
6. Data only, not investment advice.

Catalog and prices: https://www.blockchainiq.co/api/x402/v1
