---
name: indigo-tx-execution
description: 'Take an Indigo unsigned transaction from build to submission without losing it to a deadline.'
allowed-tools: Read, Glob, Grep
license: MIT
metadata:
  author: indigoprotocol
  version: '0.1.0'
---

# Executing Indigo Transactions

Every Indigo write tool returns an **unsigned transaction** — the server holds no keys
and never submits anything. Getting that transaction signed and on-chain is the agent's
job, and it is where most integrations lose transactions. This skill is the shared
execution discipline behind every other strategy here.

## What a write tool returns

```json
{
  "unsignedTx": "84a800868258...",
  "txHash": "108f0f69b1dba4ce35a7f3e83950c892f6c604649acb3b47c63a1253b990811c",
  "fee": "1159200",
  "summary": {
    "type": "open_cdp",
    "description": "Open iUSD CDP with 10000000 lovelace collateral, minting 1000000",
    "inputs": { "...": "..." },
    "pyth": {
      "price": "4.619234000740",
      "priceTimestamp": "2026-08-21T09:52:41.000Z",
      "submitBefore": "2026-08-21T09:57:21.000Z"
    }
  }
}
```

Read `summary` back to the user before asking them to sign. `fee` is in lovelace.
`txHash` is what to watch for on-chain afterwards.

## The deadline

**If `summary.pyth` is present, the transaction expires.** Every mainnet iAsset is
Pyth-priced, so this is the normal case, not an edge case. The on-chain feed validator
accepts the transaction only until `submitBefore` — roughly four and a half minutes from
the build.

That changes the order in which you do things:

1. Gather everything the user needs to decide **first** — position, price, health impact
2. Get their intent confirmed **before** building
3. Build
4. Sign and submit immediately
5. If `submitBefore` has passed, **rebuild** — never submit a stale transaction

A rebuilt transaction has a different `txHash` and a slightly different price. Say so;
do not present it as the same transaction the user already approved if the terms moved
materially.

## Signing

The server deliberately holds no keys. Routes, in rough order of preference:

- **`cardano-mcp`** (`github.com/IndigoProtocol/cardano-mcp`) — takes the unsigned CBOR
  and signs with a configured wallet. Does not support Ledger.
- **A wallet's transaction viewer** — Eternl and others accept pasted CBOR. This is the
  hardware-wallet path, and it is slow: assume the user will need the full window.
- **The user's own backend** — for server integrations that hold their own keys.

For a hardware wallet, warn about the deadline *before* building, not after. A user who
walks away mid-signature comes back to an expired transaction and no explanation.

## Failure modes

| Message | Meaning | Action |
|---|---|---|
| "is Ns old, beyond the 280s on-chain validity window" | Price feed lagged at build time | Retry the build |
| "Insufficient input in transaction" | Not enough ADA for amount + fee + script collateral | Lower the amount or fund the address |
| "Collateral asset is delisted" | The iAsset can no longer be used | Nothing to do — the position is frozen at its delisting price |
| Submission rejected on validity interval | Signed after `submitBefore` | Rebuild, re-sign, resubmit |
| `Mcp-Session-Id header is required` | Transport-level, not the transaction | Re-initialize the MCP session |

## What not to do

- Do not cache an unsigned transaction across turns and offer it later.
- Do not retry a submission that failed on its validity interval — it can never succeed.
- Do not build a transaction "to show what it would look like" and leave it hanging; if
  the user is only exploring, quote the numbers instead.
- Do not report a transaction as complete on a successful build. Building is not
  submitting, and `txHash` exists before the transaction does.

## Example Prompts

- "Open the CDP and walk me through signing it"
- "How long do I have to sign this?"
- "The transaction expired — build it again"
