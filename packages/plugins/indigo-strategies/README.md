# @indigoprotocol/indigo-strategies

Strategy skills for the [Indigo Protocol](https://indigoprotocol.io) on Cardano.

The `indigo-defi` and `indigo-data` packages document what each MCP tool does. This one
covers what to do with them: the workflows a user actually asks for, and the judgement
that separates a useful answer from a technically correct one.

## Skills

| Skill | Description |
|-------|-------------|
| indigo-tx-execution | Take an unsigned transaction from build to submission before it expires |
| indigo-liquidation-guard | Watch CDPs for liquidation risk and repair the ones drifting |
| indigo-yield-router | Compare stability pool, staking and DEX yields, and move capital |
| indigo-liquidation-hunter | Scan for undercollateralised CDPs and liquidate them |
| indigo-peg-arb | Spot oracle/DEX price gaps and pick the route that closes them |

## Install

```bash
# Agent Skills CLI
npx skills add IndigoProtocol/indigo-ai

# Branded installer
npx @indigoprotocol/indigo-skills

# npm
npm install @indigoprotocol/indigo-strategies
```

## MCP Server

All tools require the `@indigoprotocol/indigo-mcp` server:

```bash
npx @indigoprotocol/indigo-mcp
```

`BLOCKFROST_API_KEY` is required for anything that builds a transaction.

## A note on transaction deadlines

Every mainnet iAsset is priced through Pyth, and a transaction built from a Pyth price
is only valid on-chain for 280 seconds. Write tools return that deadline as
`summary.pyth.submitBefore`. Agents should confirm intent before building and rebuild
rather than submitting an expired transaction — `indigo-tx-execution` covers this in
full.

## License

MIT
