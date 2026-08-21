# @indigoprotocol/indigo-defi

DeFi skills for the [Indigo Protocol](https://indigoprotocol.io) on Cardano.

## Skills

| Skill | Description |
|-------|-------------|
| indigo-cdp | Manage Collateralized Debt Positions (CDPs) |
| indigo-stability | Manage Stability Pool positions |
| indigo-staking | Manage INDY staking positions |
| indigo-redemption | Manage redemptions and ROB positions |
| indigo-interest | Track and settle interest accruing on CDP debt |

## Install

```bash
# Agent Skills CLI
npx skills add IndigoProtocol/indigo-ai

# Branded installer
npx @indigoprotocol/indigo-skills

# npm
npm install @indigoprotocol/indigo-defi
```

## MCP Server

All tools require the `@indigoprotocol/indigo-mcp` server:

```bash
npx @indigoprotocol/indigo-mcp
```

## License

MIT
