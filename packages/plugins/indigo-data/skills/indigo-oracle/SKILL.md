---
name: indigo-oracle
description: 'Read Indigo iAsset prices from their on-chain oracles, including Pyth-priced assets.'
allowed-tools: Read, Glob, Grep
license: MIT
metadata:
  author: indigoprotocol
  version: '0.1.0'
---

# Indigo Oracles & Pricing

Every Indigo price decision — collateral ratios, liquidation eligibility, redemption
value — comes from an oracle. This skill covers reading those prices and understanding
which pricing mechanism an iAsset uses, because that choice changes how transactions
against it behave.

## Prerequisites

- `@indigoprotocol/indigo-mcp` server running
- `BLOCKFROST_API_KEY` set — oracle reads query on-chain datums, unlike the analytics
  endpoints behind `get_asset_price`

## MCP Tools

- `get_oracle_price` — on-chain price for an iAsset, whichever oracle it uses
- `get_pyth_price` — current Pyth price plus the asset's on-chain feed configuration
- `feed_price_oracle` — push a new price to an OracleNft-backed oracle (admin only)

## The three pricing modes

An iAsset's collateral-asset datum names one of three price sources. `get_oracle_price`
reports which one applies as `source`:

| `source` | Meaning | Price comes from |
|---|---|---|
| `DeferredValidation (Pyth)` | Pyth-priced — **all mainnet iAssets today** | A signed Pyth message, valid for 280 seconds |
| `OracleNft` | Indigo's own oracle UTxO | The oracle datum, valid until `expirationTime` |
| `Delisted` | Asset retired | A frozen price fixed at delisting |

Do not assume a mode. An asset can move between them by governance, and the branch you
are on determines whether a write transaction carries a deadline.

## Reading a price

**Prompt:** "What's iBTC trading at?"

1. Call `get_oracle_price({ asset: "iBTC" })`
2. Read `source` before using the number

```json
{
  "asset": "iBTC",
  "source": "DeferredValidation (Pyth)",
  "price": "361253.177832897093",
  "priceTimestamp": "2026-08-21T09:54:36.000Z",
  "validUntil": "2026-08-21T09:59:16.000Z",
  "stale": false
}
```

`price` is denominated in **ADA per unit of the iAsset**, not USD. iBTC at 361253 means
one iBTC costs 361,253 ADA. For a USD figure, combine with `get_ada_price`.

If `stale` is `true` the analytics feed has fallen behind; the number is still
informative for display, but any transaction built from it will be rejected. Re-read
rather than acting on it.

## The 280-second rule

This is the single most important thing to know about Pyth-priced assets.

A transaction that depends on a price embeds the signed Pyth message that produced it,
and the on-chain feed validator only accepts that transaction for **280 seconds** after
the price timestamp. Every price-dependent write tool returns this in
`summary.pyth.submitBefore`.

So the shape of a correct write flow is:

1. Build the transaction (`open_cdp`, `withdraw_cdp`, `mint_cdp`, `redeem_cdp`,
   `freeze_cdp`, `leverage_cdp`, `redeem_rob`)
2. Sign and submit **before** `submitBefore`
3. If that deadline passes — the user stepped away, a hardware wallet took its time —
   **rebuild** rather than submitting what you have

Building from an already-expired price fails immediately with a message saying how old
the update was. That is deliberate: failing at build time is better than a submission
that can never land.

See [Pyth pricing](references/pyth.md) for how the price is derived and what the
transaction carries.

## Feeding an oracle (admin)

`feed_price_oracle` only applies to `OracleNft` assets and requires operator
configuration (`ORACLE_OWNER_PKH`, `ORACLE_BIAS_TIME_MS`, `ORACLE_EXPIRATION_PERIOD_MS`).
It rejects Pyth-priced assets outright — those are updated by publishing a signed Pyth
message, not by this tool. Unless the user is an Indigo oracle operator, this is not the
tool they want.

## Example Prompts

- "What's the current oracle price for iUSD?"
- "Is iETH priced by Pyth or by an Indigo oracle?"
- "How long do I have to sign this transaction?"
- "Show me the Pyth feed configuration for iSOL"
