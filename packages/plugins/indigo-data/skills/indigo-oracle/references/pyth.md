# Pyth pricing on Indigo

Background for agents that build transactions against Pyth-priced iAssets. You do not
need any of this to read a price — `get_oracle_price` and `get_pyth_price` handle it —
but it explains why the deadline exists and what a failure means.

## Where the price comes from

Indigo does not store Pyth prices on-chain. Instead, a transaction that needs a price
carries a **signed Pyth message** — a Solana-format payload signed by a trusted Pyth
publisher — and the on-chain feed validator derives the price from it during validation.

The MCP server fetches that message from the Indigo analytics API at build time and
embeds it. Nothing needs to be pushed on-chain beforehand, and no separate "update the
oracle" step exists for the user.

## How a price is derived from a feed

The `feedConfig` in `get_pyth_price` describes how the iAsset's ADA price is computed
from raw Pyth feeds:

- `value` — a single feed used directly
- `inverse` — one divided by the feed (iUSD/ADA is the inverse of the ADA/USD feed)
- `divide` — one feed over another (iBTC/ADA is BTC/USD ÷ ADA/USD)

That is why `get_pyth_price` for iUSD reports one price feed while iBTC reports two.

## What the transaction carries

A Pyth-priced transaction differs from an oracle-NFT one in four visible ways:

1. **Two withdrawals** — the Pyth state's withdraw script and the asset's feed validator.
   These are how the signed message is presented to the chain.
2. **Reference inputs** — the Pyth state UTxO and the feed validator's script reference.
3. **A 280-second validity window** — lower bound at the price timestamp, upper bound
   280 seconds later.
4. **No price-oracle reference input** — the builders reject being handed both a Pyth
   message and an oracle reference.

## Failure modes

| Symptom | Cause | What to do |
|---|---|---|
| "is Ns old, beyond the 280s on-chain validity window" | The available price update is already expired | Retry the build; it picks up a newer update |
| Submission rejected as outside its validity interval | Signing took longer than the window | Rebuild and re-sign; do not resubmit |
| "Missing Pyth message" | A price-dependent builder was called without one | Server-side bug — report it |
| "Cannot pass price oracle oref" | Both an oracle reference and a Pyth message were supplied | Server-side bug — report it |

## Practical guidance for agents

- Treat `submitBefore` as a hard deadline, not advice.
- Do not cache a built transaction across a conversation turn where the user may go away.
- If you are presenting a transaction for approval, tell the user how long they have.
- For a slow signing path — a hardware wallet, a multi-party approval — build the
  transaction **last**, after everything else the user needs to confirm.
