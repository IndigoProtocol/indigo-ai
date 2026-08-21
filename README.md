```
██╗███╗   ██╗██████╗ ██╗ ██████╗  ██████╗
██║████╗  ██║██╔══██╗██║██╔════╝ ██╔═══██╗
██║██╔██╗ ██║██║  ██║██║██║  ███╗██║   ██║
██║██║╚██╗██║██║  ██║██║██║   ██║██║   ██║
██║██║ ╚████║██████╔╝██║╚██████╔╝╚██████╔╝
╚═╝╚═╝  ╚═══╝╚═════╝ ╚═╝ ╚═════╝  ╚═════╝
███████╗██╗  ██╗██╗██╗     ██╗     ███████╗
██╔════╝██║ ██╔╝██║██║     ██║     ██╔════╝
███████╗█████╔╝ ██║██║     ██║     ███████╗
╚════██║██╔═██╗ ██║██║     ██║     ╚════██║
███████║██║  ██╗██║███████╗███████╗███████║
╚══════╝╚═╝  ╚═╝╚═╝╚══════╝╚══════╝╚══════╝
```

[![npm indigo-skills](https://img.shields.io/npm/dm/@indigoprotocol/indigo-skills?label=indigo-skills)](https://www.npmjs.com/package/@indigoprotocol/indigo-skills)
[![npm openclaw-indigo](https://img.shields.io/npm/dm/@indigoprotocol/openclaw-indigo?label=openclaw-indigo)](https://www.npmjs.com/package/@indigoprotocol/openclaw-indigo)
[![npm indigo-defi](https://img.shields.io/npm/dm/@indigoprotocol/indigo-defi?label=indigo-defi)](https://www.npmjs.com/package/@indigoprotocol/indigo-defi)
[![npm indigo-data](https://img.shields.io/npm/dm/@indigoprotocol/indigo-data?label=indigo-data)](https://www.npmjs.com/package/@indigoprotocol/indigo-data)

# Indigo AI Skills

AI skills for the [Indigo Protocol](https://indigoprotocol.io) on Cardano — manage CDPs, stability pools, staking, and DeFi operations through AI agents.

## Quick Start

```bash
npx @indigoprotocol/indigo-skills

# Standard Agent Skills CLI
npx skills add IndigoProtocol/indigo-ai
```

## Packages

| Package | Description | Skills | Downloads |
|---------|-------------|--------|-----------|
| [`@indigoprotocol/indigo-defi`](packages/plugins/indigo-defi) | DeFi operations — CDPs, stability pools, staking, redemptions, interest | 5 skills, 41 MCP tools | [![npm](https://img.shields.io/npm/dm/@indigoprotocol/indigo-defi?label=npm)](https://www.npmjs.com/package/@indigoprotocol/indigo-defi) |
| [`@indigoprotocol/indigo-data`](packages/plugins/indigo-data) | Data & analytics — prices, TVL, governance, DEX, oracles, stableswap, IPFS | 7 skills, 29 MCP tools | [![npm](https://img.shields.io/npm/dm/@indigoprotocol/indigo-data?label=npm)](https://www.npmjs.com/package/@indigoprotocol/indigo-data) |
| [`@indigoprotocol/openclaw-indigo`](packages/plugins/openclaw-indigo) | OpenClaw plugin — Telegram, Discord, Slack integration | commands, alerts, formatters | [![npm](https://img.shields.io/npm/dm/@indigoprotocol/openclaw-indigo?label=npm)](https://www.npmjs.com/package/@indigoprotocol/openclaw-indigo) |
| [`@indigoprotocol/indigo-skills`](packages/indigo-skills) | CLI installer — delegates to `npx skills add` | — | [![npm](https://img.shields.io/npm/dm/@indigoprotocol/indigo-skills?label=npm)](https://www.npmjs.com/package/@indigoprotocol/indigo-skills) |

## Installation

### Agent Skills CLI

```bash
npx skills add IndigoProtocol/indigo-ai
```

### ClawHub

```bash
clawhub install indigo-cdp
```

### OpenClaw

```bash
openclaw plugins install @indigoprotocol/openclaw-indigo
```

### Manual MCP Setup

Add the Indigo MCP server to your agent configuration:

```json
{
  "mcpServers": {
    "indigo": {
      "command": "npx",
      "args": ["@indigoprotocol/indigo-mcp"]
    }
  }
}
```

This works with Claude Code (`.claude/config.json`), Cursor (`.cursor/mcp.json`), Windsurf (`.windsurf/mcp.json`), and any MCP-compatible agent.

## Skills Overview

### indigo-defi

| Skill | Description | Key Tools |
|-------|-------------|-----------|
| [indigo-cdp](packages/plugins/indigo-defi/skills/indigo-cdp/SKILL.md) | CDP management — open, close, deposit, withdraw, mint, burn | `open_cdp`, `close_cdp`, `analyze_cdp_health`, `leverage_cdp` |
| [indigo-stability](packages/plugins/indigo-defi/skills/indigo-stability/SKILL.md) | Stability pool accounts | `create_sp_account`, `adjust_sp_account`, `close_sp_account` |
| [indigo-staking](packages/plugins/indigo-defi/skills/indigo-staking/SKILL.md) | INDY staking positions | `open_staking_position`, `adjust_staking_position`, `distribute_staking_rewards` |
| [indigo-redemption](packages/plugins/indigo-defi/skills/indigo-redemption/SKILL.md) | Redemption & ROB positions | `open_rob`, `adjust_rob`, `redeem_rob`, `get_order_book` |
| [indigo-interest](packages/plugins/indigo-defi/skills/indigo-interest/SKILL.md) | Interest accrual and settlement on CDP debt | `get_interest_oracle`, `collect_interest`, `distribute_interest` |

### indigo-data

| Skill | Description | Key Tools |
|-------|-------------|-----------|
| [indigo-assets](packages/plugins/indigo-data/skills/indigo-assets/SKILL.md) | iAsset and token prices | `get_assets`, `get_asset_price`, `get_ada_price`, `get_indy_price` |
| [indigo-analytics](packages/plugins/indigo-data/skills/indigo-analytics/SKILL.md) | TVL, APR, DEX yields | `get_tvl`, `get_protocol_stats`, `get_apr_rewards`, `get_dex_yields` |
| [indigo-governance](packages/plugins/indigo-data/skills/indigo-governance/SKILL.md) | Protocol params, polls, sync status | `get_protocol_params`, `get_polls`, `get_temperature_checks` |
| [indigo-dex](packages/plugins/indigo-data/skills/indigo-dex/SKILL.md) | SteelSwap, Iris pools, balances | `get_steelswap_estimate`, `get_iris_liquidity_pools` |
| [indigo-ipfs](packages/plugins/indigo-data/skills/indigo-ipfs/SKILL.md) | IPFS storage and collector UTXOs | `store_on_ipfs`, `retrieve_from_ipfs`, `get_collector_utxos` |
| [indigo-oracle](packages/plugins/indigo-data/skills/indigo-oracle/SKILL.md) | Oracle prices, Pyth feeds, the 280s deadline | `get_oracle_price`, `get_pyth_price`, `feed_price_oracle` |
| [indigo-stableswap](packages/plugins/indigo-data/skills/indigo-stableswap/SKILL.md) | Mint and redeem iAssets at par | `get_stableswap_pool`, `create_stableswap_order`, `cancel_stableswap_order` |

### indigo-strategies

Workflows rather than tool documentation — what to do with the tools, and when not to.

| Skill | Description | Key Tools |
|-------|-------------|-----------|
| [indigo-tx-execution](packages/plugins/indigo-strategies/skills/indigo-tx-execution/SKILL.md) | Build → sign → submit before the transaction expires | every write tool |
| [indigo-liquidation-guard](packages/plugins/indigo-strategies/skills/indigo-liquidation-guard/SKILL.md) | Watch your own CDPs and repair the ones drifting | `analyze_cdp_health`, `deposit_cdp`, `burn_cdp` |
| [indigo-yield-router](packages/plugins/indigo-strategies/skills/indigo-yield-router/SKILL.md) | Compare stability pool, staking and DEX yields | `get_apr_rewards`, `create_sp_account`, `adjust_sp_account` |
| [indigo-liquidation-hunter](packages/plugins/indigo-strategies/skills/indigo-liquidation-hunter/SKILL.md) | Find undercollateralised CDPs and liquidate them | `get_all_cdps`, `analyze_cdp_health`, `liquidate_cdp` |
| [indigo-peg-arb](packages/plugins/indigo-strategies/skills/indigo-peg-arb/SKILL.md) | Oracle vs DEX price gaps, and the route that closes them | `get_oracle_price`, `get_steelswap_estimate`, `open_rob` |

## Workspace Structure

```
packages/
  plugins/
    indigo-defi/              # @indigoprotocol/indigo-defi
      CLAUDE.md               # Agent instructions (37 MCP tools)
      skills/
        indigo-cdp/
        indigo-stability/
        indigo-staking/
        indigo-redemption/
    indigo-data/              # @indigoprotocol/indigo-data
      CLAUDE.md               # Agent instructions (23 MCP tools)
      skills/
        indigo-assets/
        indigo-analytics/
        indigo-governance/
        indigo-dex/
        indigo-ipfs/
    openclaw-indigo/          # @indigoprotocol/openclaw-indigo
  indigo-skills/              # @indigoprotocol/indigo-skills (CLI installer)
  shared/                     # @indigoprotocol/shared
.claude-plugin/               # Claude plugin discovery manifest
marketplace.json              # skills.sh marketplace listing
```

## Links

- [Indigo Protocol](https://indigoprotocol.io)
- [Indigo MCP Server](https://github.com/IndigoProtocol/indigo-mcp)
- [Indigo Protocol Documentation](https://docs.indigoprotocol.io)

## License

MIT — Indigo Protocol