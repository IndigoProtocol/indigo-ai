---
name: indigo-liquidation-hunter
description: 'Scan Indigo for undercollateralised CDPs and liquidate them through the stability pool.'
allowed-tools: Read, Glob, Grep
license: MIT
metadata:
  author: indigoprotocol
  version: '0.1.0'
---

# Liquidation Hunter

Find CDPs that have fallen below their minimum collateral ratio and liquidate them.
Liquidation is permissionless and keeps the protocol solvent: the stability pool absorbs
the debt and receives the collateral. This skill is for keepers and stability pool
depositors, not for someone managing their own loan — for that, see
`indigo-liquidation-guard`.

## Prerequisites

- `@indigoprotocol/indigo-mcp` server running
- `BLOCKFROST_API_KEY`
- A funded address to pay fees. **The liquidator does not need to hold the iAsset** —
  the stability pool supplies it. The caller supplies the transaction.

## Tools used

`get_all_cdps`, `analyze_cdp_health`, `get_oracle_price`, `get_stability_pools`,
`liquidate_cdp`

## The scan

1. `get_all_cdps({ asset, limit, offset })` — page through open positions. All three
   parameters are optional; supply `asset` to focus, and page rather than pulling
   everything at once.
2. `get_oracle_price({ asset })` — the price the ratios stand on.
3. `analyze_cdp_health({ owner })` for candidates — it accounts for accrued interest,
   which matters here: interest is what pushes most positions over the line, and a ratio
   computed from mint amounts alone will miss them.
4. `get_stability_pools()` — **check the pool can absorb the debt before building.** A
   liquidation against an underfunded pool fails; that is a wasted fee, not a free
   attempt.

## Liquidating

```
liquidate_cdp({ address, asset, cdpTxHash, cdpOutputIndex })
```

Returns an unsigned transaction. Note that `liquidate_cdp` has no price dependency —
eligibility is settled on-chain — so it carries no Pyth deadline. That makes it more
forgiving than most Indigo writes, though the position may still be gone before you
submit.

## This is a race

Liquidations are competitive and mostly bot-run. Design around that:

- **Verify immediately before building.** A position identified thirty seconds ago may
  already be liquidated, and a stale scan wastes fees on transactions that cannot land.
- **Expect to lose most of them.** A human-paced agent will not beat dedicated keepers
  to obvious targets. Set that expectation rather than implying easy returns.
- **Failure is normal.** A liquidation that fails because someone else got there first
  is not a bug.

## What the user is actually asking

"Show me at-risk CDPs" often is not a liquidation request. It may be market curiosity,
or checking on the health of a pool they are deposited in. Read the intent before
proposing to spend money — and if they hold a stability pool position, the more useful
answer is usually what the liquidations would do to *their* deposit.

## Worked example

**Prompt:** "Are there any liquidatable CDPs right now?"

1. `get_oracle_price({ asset: "iUSD" })` → the current price
2. `get_all_cdps({ asset: "iUSD", limit: 200 })` → open positions
3. `analyze_cdp_health` across the owners → three below minimum
4. `get_stability_pools()` → the iUSD pool covers all three
5. Report: three positions, their sizes, their ratios, and that they are competitive
6. Only if the user wants to act: `liquidate_cdp` for a chosen position, then
   `indigo-tx-execution`

## Example Prompts

- "Are there any liquidatable CDPs right now?"
- "Scan iBTC positions for liquidation candidates"
- "Can the stability pool cover the positions that are underwater?"
- "Liquidate that CDP"
