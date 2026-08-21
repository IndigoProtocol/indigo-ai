---
name: indigo-peg-arb
description: 'Spot gaps between an iAsset oracle price and its DEX price, and pick the route that closes them.'
allowed-tools: Read, Glob, Grep
license: MIT
metadata:
  author: indigoprotocol
  version: '0.1.0'
---

# Peg Arbitrage

An iAsset has two prices: the oracle price the protocol values it at, and whatever a DEX
will pay for it. When they diverge, there is a trade — and Indigo gives several routes to
take it. This skill is about spotting the gap and choosing the route honestly, including
the frequent case where the gap does not cover its own costs.

## Prerequisites

- `@indigoprotocol/indigo-mcp` server running
- `BLOCKFROST_API_KEY` for any route that builds a transaction

## Tools used

`get_oracle_price`, `get_asset_price`, `get_steelswap_estimate`,
`get_iris_liquidity_pools`, `get_stableswap_pool`, `create_stableswap_order`,
`get_redemption_queue`, `get_order_book`, `open_rob`, `redeem_cdp`

## Finding the gap

1. `get_oracle_price({ asset })` — the protocol's price, in ADA per iAsset
2. `get_steelswap_estimate({ tokenIn, tokenOut, amountIn })` — what a DEX will actually
   give for the size in question, slippage included
3. `get_iris_liquidity_pools({ tokenA, tokenB })` — depth across DEXes, to see whether
   the size is realistic at all

Compare at the **size the user intends**, not per unit. A 2% gap on paper is routinely
eaten by slippage on anything large, and a quote for 100 iUSD says nothing about 100,000.

## Which way the gap points

**iAsset trading below oracle price** — cheap on the DEX. Routes:

- Buy on the DEX and redeem into collateral (`get_redemption_queue`, `redeem_cdp`)
- Place an ROB buy order below peg and let it fill (`open_rob`)
- Redeem through stableswap if the pool is deep (`create_stableswap_order` with
  `minting: false`)

**iAsset trading above oracle price** — expensive on the DEX. Routes:

- Mint against collateral (`open_cdp` / `mint_cdp`) and sell into the premium
- Mint through stableswap (`create_stableswap_order` with `minting: true`) and sell

Minting to sell opens debt. That is a leveraged position with an interest cost and a
liquidation risk, not a closed round trip — say so plainly. A user who thinks they are
arbitraging and wakes up with a CDP has been badly served.

## Costs to net out before calling it a trade

- DEX slippage at real size, not the quoted mid
- Stableswap or DEX fees
- Cardano transaction fees on every leg
- Interest, if the route opens debt
- Time: ROB orders and stableswap orders queue; the gap may close while you wait

If what remains is thin, say the trade is not worth doing. That is the answer most of
the time, and it is a more useful one than a route with a negative expected value.

## Worked example

**Prompt:** "Is iUSD off peg?"

1. `get_oracle_price({ asset: "iUSD" })` → 4.65 ADA per iUSD
2. `get_steelswap_estimate({ tokenIn: "ADA", tokenOut: "iUSD", amountIn: 10000 })` →
   implies 4.51 ADA per iUSD
3. iUSD is roughly 3% cheap on the DEX at that size
4. `get_redemption_queue({ asset: "iUSD" })` → what redeeming would return
5. Report the gap, the two viable routes, and the costs each carries
6. Only on explicit confirmation, build the first leg, then `indigo-tx-execution`

## Multi-leg discipline

These routes have more than one transaction and the second is not guaranteed. Before the
first leg, tell the user what happens if the second does not land — usually that they are
left holding the iAsset, exposed to the price they were trying to arbitrage. Never build
leg two automatically because leg one succeeded.

## Example Prompts

- "Is iUSD trading off its peg?"
- "What's the best route to buy iBTC right now?"
- "Compare minting iUSD against buying it on a DEX"
- "Would redeeming be profitable at current prices?"
