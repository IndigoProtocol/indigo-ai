---
name: indigo-yield-router
description: 'Compare Indigo stability pool, staking and DEX yields, and move capital to the best one.'
allowed-tools: Read, Glob, Grep
license: MIT
metadata:
  author: indigoprotocol
  version: '0.1.0'
---

# Yield Router

Indigo pays yield in three different shapes, and they are not comparable at face value.
This skill is about answering "where should my capital sit" honestly, including the
cases where the answer is "leave it where it is."

## Prerequisites

- `@indigoprotocol/indigo-mcp` server running
- `BLOCKFROST_API_KEY` for any move

## Tools used

`get_apr_rewards`, `get_apr_by_key`, `get_stability_pools`, `get_sp_account_by_owner`,
`get_staking_info`, `get_dex_yields`, `create_sp_account`, `adjust_sp_account`,
`process_sp_request`, `open_staking_position`, `adjust_staking_position`

## The three venues

| Venue | Yield source | Capital form | Main risk |
|---|---|---|---|
| Stability pool | Liquidation proceeds + INDY rewards | iAssets | You end up holding liquidated collateral instead of your deposit |
| INDY staking | Protocol fees | INDY | INDY price; positions have unlock terms |
| DEX liquidity | Trading fees | LP pairs | Impermanent loss |

They are denominated differently. A stability pool APR is earned on iAssets the user
must first acquire; a staking APR is earned on INDY they must first hold. Quoting the
highest number without saying what the user has to buy to reach it is misleading.

## The comparison

1. `get_apr_rewards()` — current APRs across the protocol
2. `get_stability_pools()` — pool sizes; a small pool's APR moves a lot when capital
   arrives, including the user's own
3. `get_staking_info()` — staking terms and totals
4. `get_dex_yields()` — DEX-side yields for iAsset pairs
5. `get_sp_account_by_owner({ owners })` and `get_staking_positions_by_owner` — what the
   user already has, so the recommendation is a *change*, not a fresh allocation

Present a table with the APR, what capital it requires, and the risk in one clause.
Then a recommendation, with the reason.

## Moving capital

**Into a stability pool:** `create_sp_account({ address, asset, amount })` for a new
account, or `adjust_sp_account({ address, asset, amount, accountTxHash,
accountOutputIndex })` to change an existing one.

Stability pool changes are queued, not immediate — they settle at an epoch boundary and
may need `process_sp_request({ address, asset, accountTxHash, accountOutputIndex })`
afterwards. Tell the user their capital is not instantly available; that delay is
usually the deciding factor in whether chasing a few points of APR is worth it.

**Into staking:** `open_staking_position({ address, amount })` or
`adjust_staking_position`. Check unlock terms before recommending a move out — locked
INDY is not liquid capital.

## The honest part

- **Do not chase small spreads.** Moving costs fees, costs the epoch delay, and dilutes
  the very APR being chased. Under a couple of points, say so and recommend staying.
- **Say what the deposit becomes.** Stability pool depositors absorb liquidations: the
  iUSD deposited comes back partly as ADA collateral at a discount. That is the yield,
  and it means the user's asset mix changes without them trading.
- **APRs are backward-looking.** Liquidation-driven yield spikes in volatile weeks and
  dries up in quiet ones. A number from a violent week is not a forecast.
- **Never move without explicit confirmation** of venue and amount.

## Worked example

**Prompt:** "Where's the best yield on Indigo right now?"

1. `get_apr_rewards()` → iUSD stability pool 14%, iBTC 9%, INDY staking 6%
2. `get_stability_pools()` → the iUSD pool is large; the user's size will not move it
3. `get_sp_account_by_owner({ owners })` → the user already has 5,000 iUSD in the iBTC pool
4. Report both, note the 5-point gap is worth acting on but costs an epoch of delay
5. On confirmation: `adjust_sp_account` to withdraw from iBTC, then `create_sp_account`
   or `adjust_sp_account` on the iUSD side once the withdrawal settles
6. Hand each transaction to `indigo-tx-execution`

## Example Prompts

- "What's the best yield on Indigo right now?"
- "Should I move my stability pool deposit?"
- "Compare stability pool APR against INDY staking"
- "How much am I earning across my positions?"
