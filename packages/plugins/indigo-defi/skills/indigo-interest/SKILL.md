---
name: indigo-interest
description: 'Track and settle the interest that accrues on Indigo CDP debt.'
allowed-tools: Read, Glob, Grep
license: MIT
metadata:
  author: indigoprotocol
  version: '0.1.0'
---

# Indigo Interest

CDP debt on Indigo accrues interest continuously. It is not a fee charged at close —
it compounds against the position and is settled on-chain, which means a CDP that looks
healthy on the collateral you deposited can drift toward liquidation while you do
nothing at all.

## Prerequisites

- `@indigoprotocol/indigo-mcp` server running
- `BLOCKFROST_API_KEY` for the write tools

## MCP Tools

- `get_interest_oracle` — current interest rate and accrual state for an iAsset
- `collect_interest` — settle accrued interest on one or more CDPs
- `distribute_interest` — distribute collected interest to stakers and treasury (keeper)
- `feed_interest_oracle` — set a new interest rate (governance/admin only)

## Reading the rate

**Prompt:** "What's the interest rate on iUSD debt?"

Call `get_interest_oracle({ asset: "iUSD" })`. It returns the current rate along with
the oracle's accrual bookkeeping — `unitaryInterest`, the running accumulator, and
`lastUpdated`.

Rates are per-asset and set by governance, so a portfolio spread across iUSD and iBTC
can be paying two different rates. When a user asks "what is my debt costing me",
check each asset they hold debt in, not just one.

## Why it matters to a CDP owner

Interest raises debt, and debt is the denominator of the collateral ratio. Two
consequences worth surfacing without being asked:

- A position sitting untouched gets riskier over time. "I haven't touched it" is not the
  same as "nothing has changed."
- `analyze_cdp_health` already accounts for accrued interest, so trust its ratio over
  any figure computed from the original mint amount.

## Settling interest

`collect_interest` takes the CDPs to settle:

| Parameter | Type | Required | Description |
|---|---|---|---|
| `address` | `string` | Yes | Bech32 address that signs |
| `asset` | `string` | Yes | iAsset whose CDPs are being settled |
| `cdps` | `array` | Yes | CDP UTxO references to collect against |

Collection is permissionless — anyone can settle anyone's interest, because it moves
what is owed into the protocol's collector, it does not take a position's collateral.
Users normally do not need to call it: it happens as part of other CDP operations. Reach
for it directly when a keeper wants to force settlement, or when a user is reconciling
exactly what they owe.

`distribute_interest` then moves collected interest from the collector UTxOs to INDY
stakers and the treasury. It takes `collectorTxHashes` and `collectorOutputIndices` and
is a keeper operation — pair it with `get_collector_utxos` to find the inputs.

## Admin: changing the rate

`feed_interest_oracle` requires `newInterestRate`, `oracleBiasTime` and `oracleOwner`,
none of which are discoverable from the protocol — they come from operator
configuration. Unless the user is running Indigo's oracle infrastructure, this is not
the tool they are after; a rate change is a governance action.

## Example Prompts

- "What interest am I paying on my iUSD loan?"
- "Has interest pushed my CDP closer to liquidation?"
- "Settle the accrued interest on my positions"
- "Which iAsset has the cheapest borrowing rate right now?"
