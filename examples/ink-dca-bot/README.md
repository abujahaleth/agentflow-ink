# AgentFlow — Autonomous Ink Mainnet (57073) Multi-DEX DCA Bot

A zero-bloat, ready-to-run autonomous DCA & guarded swap bot for **Ink Mainnet (`57073`)** powered by the live **AgentFlow Remote MCP** (`https://agentflow-ink.vercel.app/api/mcp`).

## Features
- **Live Multi-DEX Aggregation on Ink Mainnet:** Automatically routes across **Uniswap V4, Aero Slipstream, Velodrome Slipstream, Uniswap V3, Curve, and InkySwap** via audited KyberSwap `MetaAggregationRouterV2` (`0x6131B5fae19EA4f9D964eAc0408E4408b66337b5`).
- **Canonical Ink Tokens Built-In:** `USDC`, `USDC.e`, `USDT0`, `USDG`, `WETH`, `kBTC` (or any `0x` ERC-20 address).
- **Volume-Tiered Low Fees (`0.08% → 0.02%`):** Reads your live on-chain tier from `AgentFlowFeeTierManager` — over **10x cheaper than MetaMask Swap (`0.875%`)**.
- **Built-In Safety Guardrails:** Safe `--dry-run` mode by default, hard `--max-usd` single-order cap, and configurable `--slippage` tolerance.

## Quick Start

### 1. Safe Dry-Run (No Private Key Needed, `$0` Gas)
```bash
npm run bot:dca
# or customize pair & size:
node examples/ink-dca-bot/index.mjs --in USDC --out WETH --amount 100
node examples/ink-dca-bot/index.mjs --in USDT0 --out kBTC --amount 250
```

### 2. Live Ink Mainnet Execution
Set `OPERATOR_PRIVATE_KEY=0x...` in `.env` (funded with Ink ETH for gas and the input ERC-20 token), then run:
```bash
node examples/ink-dca-bot/index.mjs --in USDC --out WETH --amount 25 --slippage 50 --max-usd 100 --execute
```

### 3. Schedule Automated Daily DCA (`$0` via GitHub Actions or Cron)
Run on any schedule (e.g., `0 12 * * *`) to dollar-cost-average `USDC → WETH` or `USDC → kBTC` automatically on Ink Mainnet.
