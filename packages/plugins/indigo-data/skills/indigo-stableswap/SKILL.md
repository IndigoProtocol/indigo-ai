---
name: indigo-stableswap
description: 'Mint and redeem iAssets at par through Indigo stableswap pools.'
allowed-tools: Read, Glob, Grep
license: MIT
metadata:
  author: indigoprotocol
  version: '0.1.0'
---

# Indigo Stableswap

Stableswap pools let a user acquire or dispose of an iAsset without opening a CDP and
without crossing a DEX order book. For someone who just wants exposure — not a leveraged
position — this is usually the cheaper and simpler route.

## Prerequisites

- `@indigoprotocol/indigo-mcp` server running
- `BLOCKFROST_API_KEY` for order creation and cancellation

## MCP Tools

- `get_stableswap_pool` — pool state for an iAsset
- `create_stableswap_order` — queue a mint or redeem order
- `cancel_stableswap_order` — cancel an order that has not been processed

## Reading a pool

**Prompt:** "What's the iUSD stableswap pool look like?"

Call `get_stableswap_pool({ asset: "iUSD" })` and report the pool's balances and fee
configuration. Check this before quoting a size to a user: a pool that is thin on one
side will process a large order poorly, and that is visible up front.

## Placing an order

`create_stableswap_order` queues an order for a batcher to process; it does not settle
immediately.

| Parameter | Type | Required | Description |
|---|---|---|---|
| `address` | `string` | Yes | Bech32 address that signs |
| `asset` | `string` | Yes | iAsset to mint or redeem |
| `amount` | `string` | Yes | Amount in smallest units |
| `minting` | `boolean` | Yes | `true` to mint the iAsset, `false` to redeem it |

The `minting` flag is the whole direction of the trade, so confirm it in words before
building — "minting 500 iUSD" and "redeeming 500 iUSD" differ only by one boolean and
move value in opposite directions.

**Workflow:**

1. `get_stableswap_pool({ asset })` — check depth and fees
2. `create_stableswap_order({ address, asset, amount, minting })`
3. Return the unsigned transaction for signing
4. The order sits in the queue until a batcher processes it

## Cancelling

`cancel_stableswap_order` takes `orderTxHash` and `orderOutputIndex`. It only works
while the order is still pending — once a batcher has processed it, there is nothing to
cancel and the user is looking at a completed trade.

## Choosing between routes

When a user wants iAsset exposure, three paths exist and they are not interchangeable:

| Route | Use when | Cost |
|---|---|---|
| Stableswap | Straight exposure, no leverage wanted | Pool fee |
| CDP (`open_cdp`) | They want a leveraged or collateralised position | Collateral locked + interest |
| DEX (`get_steelswap_estimate`) | Stableswap is thin, or a better rate exists | Slippage + DEX fee |

Compare before recommending. A user asking to "buy some iUSD" rarely means "open a
loan", and quoting them a CDP because that is the flagship product is the wrong answer.

## Example Prompts

- "Mint 1000 iUSD through stableswap"
- "What are the fees on the iBTC stableswap pool?"
- "Cancel my pending stableswap order"
- "Is it cheaper to mint iUSD via stableswap or buy it on a DEX?"
