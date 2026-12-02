---
name: blockchainiq-pretrade-gate
description: "Pre-trade risk gate: before any swap, order, bridge or large transfer, buy Blockchain IQ's market brief and event calendar over x402 (six cents of USDC on Base in total) and get a go, caution or hold verdict with reasons, for example hold when US CPI or an FOMC decision lands within 24 hours. Use whenever the user asks to trade, rebalance or move funds, or asks whether now is a good time to act."
tags: [x402, market-data, blockchain-iq, risk]
version: 1
metadata:
  {
    "clawdbot":
      {
        "emoji": "🚦",
        "homepage": "https://github.com/astra-tc/blockchainiq-bankr-skills",
        "requires": { "bins": ["node"], "packages": ["@x402/fetch@2.33.0", "@x402/evm@2.33.0", "viem@2.58.8"] },
      },
  }
---

# Blockchain IQ pre-trade gate

Turns two paid [Blockchain IQ](https://www.blockchainiq.co/agents) calls (market brief $0.01, event risk $0.05) into one decision for the moment before an agent moves money. Paid in USDC on Base with [x402](https://x402.org). **Total price: $0.06 per check.**

## Verdicts

| verdict | when |
|---|---|
| `hold` | a top-importance (3) event within 24h, or two or more within 48h (CPI, jobs report, FOMC...) |
| `caution` | a top-importance event within 72h, any Blockchain IQ risk flag, or a move of 8%+ in 24h or 20%+ in 7d on BTC/ETH/SOL/XRP |
| `go` | none of the above |

Event times come in US Eastern and are converted to UTC with daylight saving handled (`eventInstant` in `scripts/lib.mjs`).

## How to run

```bash
node scripts/pretrade.mjs --days 3
```

Output: `{ verdict, reasons[], nextTopEvent, asOf, settlements[], costUsd, disclaimer }`. Errors print `error: ...` and exit 1.

| env var | who pays | settlements |
|---|---|---|
| `BANKR_API_KEY` (read-write key, Wallet API enabled) | the Bankr wallet, via `POST /wallet/x402-pay` | `{ amountUsd, network, payTo }` each |
| `X402_PRIVATE_KEY` (a Base key with a few cents of USDC, no ETH needed) | that key, gasless EIP-3009 | `{ transaction, payer, network }` each, with the Base tx hashes |

`X402_MAX_PER_CALL` (default `0.05`) refuses any single quote above that many dollars before anything is paid.

## Rules for the agent

1. Run it **before** the trade, never after, and once per trade decision. Do not re-run it in a loop to get a better verdict.
2. `hold`: do not place the trade. Tell the user the reasons and `nextTopEvent`, and offer to retry after it. Only proceed on a `hold` if the user explicitly overrides in this conversation.
3. `caution`: show the reasons and ask for confirmation, or cut the size, before trading.
4. `go`: continue with the trade the user asked for. It is not a recommendation to trade.
5. Mention the cost ($0.06) in your answer. If payment fails or the quote is above the cap, stop and ask the user; never raise the cap yourself.
6. Data only, not investment advice.

Catalog and prices: https://www.blockchainiq.co/api/x402/v1
