---
name: indigo-liquidation-guard
description: 'Watch a user\'s CDPs for liquidation risk and repair the ones that are drifting.'
allowed-tools: Read, Glob, Grep
license: MIT
metadata:
  author: indigoprotocol
  version: '0.1.0'
---

# Liquidation Guard

Keep a user's CDPs out of liquidation. This is the most common thing someone actually
wants from an Indigo agent: not "open a loan" but "tell me before I lose my collateral,
and fix it."

## Prerequisites

- `@indigoprotocol/indigo-mcp` server running
- `BLOCKFROST_API_KEY` for the repair transactions
- The user's address or payment key hash

## Tools used

`analyze_cdp_health`, `get_cdps_by_owner`, `get_oracle_price`, `get_interest_oracle`,
`deposit_cdp`, `burn_cdp`, `get_blockfrost_balances`

## The check

1. `analyze_cdp_health({ owner })` — ratios and risk, already inclusive of accrued
   interest. Prefer it over computing a ratio yourself.
2. For each position, note the gap between its current ratio and the asset's minimum.
3. `get_oracle_price({ asset })` for the price the ratio is standing on.

Report per position, not in aggregate. A portfolio that averages 300% can still contain
one CDP about to be liquidated, and averages hide exactly the position the user needs to
hear about.

## Bands

Judgement, not protocol rules — the protocol only enforces the minimum:

| Ratio vs minimum | Reading | Action |
|---|---|---|
| Below minimum | Liquidatable now | Repair immediately or accept liquidation |
| Under +15% | Fragile — an ordinary daily move reaches it | Repair now |
| +15% to +50% | Working position, worth watching | Report, offer a plan |
| Above +50% | Comfortable | Mention idle collateral only if asked |

## Two ways to repair

**Add collateral** (`deposit_cdp`) — raises the numerator, keeps the debt and the
exposure. The right move when the user still wants the position.

**Burn debt** (`burn_cdp`) — lowers the denominator, reduces the exposure, needs iAssets
in hand. The right move when the user wants risk off, or has no spare ADA.

Before proposing either, check what the user actually has with
`get_blockfrost_balances({ address })`. Proposing a 5,000 ADA top-up to a wallet holding
600 ADA wastes everyone's time.

Rough sizing, at a constant price: to move a position from ratio `r` to target ratio `t`,
either add collateral in proportion `(t − r) / r` of its current collateral, or burn
debt in proportion `(t − r) / t` of its current debt. Treat these as estimates to size
the conversation, then let `analyze_cdp_health` confirm after the transaction lands.

## Worked example

**Prompt:** "Am I at risk of liquidation?"

1. `analyze_cdp_health({ owner: "addr1qx...abc" })`
2. Two CDPs come back: iUSD at 168% against a 150% minimum, iBTC at 240%
3. The iUSD position is inside the fragile band — a 10% ADA drop reaches the minimum
4. `get_blockfrost_balances({ address })` shows 2,400 ADA free
5. Propose: add ~900 ADA to the iUSD CDP to reach roughly 200%, or burn ~120 iUSD
6. On the user's choice, build with `deposit_cdp` or `burn_cdp`
7. Hand off to `indigo-tx-execution` — the transaction carries a ~4.5 minute deadline

Say what would have to happen for the position to be liquidated, in the user's terms:
"ADA would have to fall about 10% from here." That is more useful than a percentage.

## Standing watch

If asked to monitor continuously, re-run the check on an interval and report only on
band changes — a position that was fragile an hour ago and is still fragile is not news.
Do not build repair transactions unprompted: they expire in minutes and they spend the
user's money. Surface the risk, let them decide.

## Example Prompts

- "Am I at risk of liquidation?"
- "How far can ADA fall before my CDP is liquidated?"
- "Top up my iUSD position to 250%"
- "Watch my positions and tell me if anything gets dangerous"
