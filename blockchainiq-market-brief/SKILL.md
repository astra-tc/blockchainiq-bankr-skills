---
name: blockchainiq-market-brief
description: "Buy Blockchain IQ's crypto market brief over x402 for one cent of USDC on Base: BTC, ETH, SOL and XRP prices with 24h/7d/30d moves, scheduled events in the next 48 hours and short risk flags. Use at the start of any trading or portfolio loop, or when the user asks for a quick market snapshot with on-chain priced data."
tags: [x402, market-data, blockchain-iq, risk]
version: 1
metadata:
  {
    "clawdbot":
      {
        "emoji": "📈",
        "homepage": "https://github.com/astra-tc/blockchainiq-bankr-skills",
        "requires": { "bins": ["node"], "packages": ["@x402/fetch@2.33.0", "@x402/evm@2.33.0", "viem@2.58.8"] },
      },
  }
---

# Blockchain IQ market brief

Pay-per-call market snapshot from [Blockchain IQ](https://www.blockchainiq.co/agents). No account and no API key: the call is paid in USDC on Base with [x402](https://x402.org). **Price: $0.01 per call.**

## What you get

`{ asOf, coins, events, flags }`
- `coins`: BTC, ETH, SOL, XRP with `price`, `change24h`, `change7d`, `change30d`, `marketCapRank` (Blockchain IQ's own on-chain DEX price)
- `events`: scheduled events in the next 48h (`date`, `time` in US Eastern, `title`, `category`, `importance` 1-3)
- `flags`: short risk strings derived from those figures

## How to run

```bash
node scripts/brief.mjs
```

The script prints one JSON object `{ data, settlement, via }` and exits 1 with `error: ...` on failure. Pick how it pays through the environment:

| env var | who pays | settlement in the output |
|---|---|---|
| `BANKR_API_KEY` (read-write key, Wallet API enabled) | the Bankr wallet, via `POST /wallet/x402-pay` | `{ amountUsd, network, payTo }` |
| `X402_PRIVATE_KEY` (a Base key with a few cents of USDC, no ETH needed) | that key, gasless EIP-3009 | `{ transaction, payer, network }` with the Base tx hash |

`X402_MAX_PER_CALL` (default `0.05`) refuses any quote above that many dollars before anything is paid.

## Rules for the agent

1. Tell the user the price ($0.01) before the first call in a session if they have not approved paid calls; do not loop the call. One brief per decision is enough.
2. Report `asOf` with the numbers. Prices are Blockchain IQ's BIQ Price; a `null` figure means unavailable, not zero.
3. If `flags` is non-empty, say so first. To act on a trade, chain into the `blockchainiq-pretrade-gate` skill.
4. If the call fails with HTTP 402 or a price-cap error, do not retry with a higher cap on your own; ask the user.
5. Data only, not investment advice.

Catalog and prices: https://www.blockchainiq.co/api/x402/v1
