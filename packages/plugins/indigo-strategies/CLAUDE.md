# Indigo Strategy Skills

Agent instructions for composing Indigo Protocol tools into workflows. Where the
`indigo-defi` and `indigo-data` skills document *what each tool does*, these describe
*what to do with them* — the sequences, the judgement calls, and the places where the
obvious action is the wrong one.

## MCP Server

All tools require the `@indigoprotocol/indigo-mcp` server:

```bash
npx @indigoprotocol/indigo-mcp
```

`BLOCKFROST_API_KEY` is required for anything that builds a transaction. Read-only
analysis works without it.

## Skills

| Skill | Answers |
|---|---|
| `skills/indigo-tx-execution/SKILL.md` | How do I get an unsigned transaction signed and on-chain before it expires? |
| `skills/indigo-liquidation-guard/SKILL.md` | Are my positions safe, and how do I repair the ones that are not? |
| `skills/indigo-yield-router/SKILL.md` | Where should my capital sit? |
| `skills/indigo-liquidation-hunter/SKILL.md` | Which CDPs can be liquidated right now? |
| `skills/indigo-peg-arb/SKILL.md` | Is this iAsset mispriced, and what is the best route? |

`indigo-tx-execution` underpins the rest — every strategy that ends in a transaction
hands off to it.

## Rules that apply across all of them

**Transactions expire.** Every mainnet iAsset is Pyth-priced, so price-dependent writes
carry a `summary.pyth.submitBefore` deadline roughly 4.5 minutes out. Confirm intent
*before* building, not after, and rebuild rather than submitting something stale.

**The server never signs or submits.** It returns unsigned CBOR. Reporting a build as a
completed action is wrong.

**Never move funds without explicit confirmation** of the venue, the amount, and the
direction. This applies to repairs, yield moves, liquidations and arbitrage legs alike.

**Prefer `analyze_cdp_health` to your own arithmetic.** It includes accrued interest,
which is what actually moves positions toward liquidation over time.

**Say when the answer is "do nothing."** Small yield spreads, thin arbitrage gaps and
comfortable collateral ratios are all cases where acting costs more than it returns. An
agent that always finds something to do is not a useful one.

**Multi-leg strategies can strand a user.** Before the first leg, say what happens if
the second does not land. Do not chain legs automatically.
