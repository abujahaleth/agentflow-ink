# AgentFlow Multi-Chain MCP Server (`@agentflow/mcp-server` v1.3.0)

[![Glama MCP Server](https://glama.ai/mcp/servers/abujahaleth/agentflow-ink/badges/score.svg)](https://glama.ai/mcp/servers/abujahaleth/agentflow-ink)

Model Context Protocol (MCP) server connecting AI agents (Claude Desktop, Cursor, Antigravity, OpenAI/Gemini agents, ElizaOS, custom bots) directly to **Ink (`57073`), Base (`8453`), Arbitrum One (`42161`), and OP Mainnet (`10`)**:

- **4-Chain Live Multi-DEX Swap Aggregation:** Pass `chain: "ink" | "base" | "arbitrum" | "optimism"` to quote and build swaps across Uniswap V3/V4, Aerodrome/Aero Slipstream, Velodrome Slipstream, Curve, Camelot & InkySwap via audited KyberSwap `MetaAggregationRouterV2` (`0x6131B5fae19EA4f9D964eAc0408E4408b66337b5`).
- **1-Click Native `ETH` + Canonical Tokens:** Supports `ETH` (no ERC-20 approval required), `USDC`, `USDC.e`, `USDT`/`USD₮0`, `USDG`, `WETH`, `kBTC`, `cbBTC`, `WBTC`, `AERO`, `ARB`, `OP`, or any `0x` ERC-20 token.
- **Volume-Tiered Low Fees:** `0.08% → 0.05% → 0.02%` (10x+ cheaper than MetaMask Swap `0.875%`).
- **ERC-4337 / ERC-7579 / EIP-7702 Smart Accounts (Ink Mainnet):** Inspect, deploy, and execute through `SmartSessionsValidator`, `SpendingLimitHook`, `LiquidityGasExecutor`, `AgentDeFiExecutor`, and `SuperchainTokenBridge`.

---

## Option 1: Zero-Setup Remote MCP (Streamable HTTP — 7 Tools)

Connect instantly with no local installation:

```json
{
  "mcpServers": {
    "agentflow-ink": {
      "url": "https://agentflow-ink.vercel.app/api/mcp"
    }
  }
}
```

---

## Option 2: Full Local stdio MCP Server (13 Tools)

### Available Tools (13 Total)

| Tool Name | Mode | Description |
| --- | :---: | --- |
| `agentflow_get_network_status` | Read | Live Ink Mainnet block number, gas price, supported tokens, 3-tier fee schedule, and 13 verified contract addresses |
| `agentflow_get_ink_prices` | Read | Live executable Ink Mainnet USD prices (`ETH`, `kBTC`, `USDC`, `USDC.e`, `USD₮0`, `USDG`) from real DEX liquidity |
| `agentflow_quote_dex_swap` | Read | Live multi-DEX swap quote across Uniswap V4, Aero, Velodrome, Uniswap V3, Curve & InkySwap with tiered fee & MetaMask savings |
| `agentflow_smart_swap` | Read / Write | Builds (`dryRun: true` default) or executes (`dryRun: false`) live 1-click Native ETH / ERC-20 multi-DEX swaps on Ink Mainnet |
| `agentflow_get_account_info` | Read | Live ETH/token balances, installed ERC-7579 modules, remaining daily `SpendingLimitHook` cap, volume fee tier, and EIP-7702 status |
| `agentflow_get_revenue_stats` | Read | Live accumulated & distributed protocol revenue across `AgentFlowRevenueVault`, `LiquidityGasExecutor`, and `InkPaymasterAdapter` |
| `agentflow_quote_fee` | Read | Exact on-chain volume-discounted fee preview for swap, vault, or liquidity actions |
| `agentflow_create_agent_account` | Write | Atomically deploys a 5-module ERC-7579 smart account (`ECDSA`, `SmartSessions`, `LiquidityExec`, `DeFiExec`, `SpendingLimitHook`) |
| `agentflow_rebalance_liquidity` | Write | Executes autonomous ERC-20 liquidity rebalancing enforced by `SpendingLimitHook` |
| `agentflow_execute_swap` | Write | Executes a slippage-protected V2 router swap via `AgentDeFiExecutor` |
| `agentflow_deposit_yield` | Write | Deposits idle agent liquidity into an ERC-4626 yield vault via `AgentDeFiExecutor` |
| `agentflow_bridge_superchain` | Write | Bridges `SuperchainERC20` (`ERC-7802`) across OP Stack Superchain networks via `0x4200...0028` |
| `agentflow_distribute_revenue` | Owner | Sweeps accumulated fees to `AgentFlowRevenueVault` and distributes to configured treasury splits |

### Build & Run Locally

```bash
cd mcp-server
npm install
npm run build
```

### Claude Desktop / Cursor / Antigravity Config

```json
{
  "mcpServers": {
    "agentflow-ink": {
      "command": "node",
      "args": ["/absolute/path/to/agentflow/mcp-server/dist/index.js"],
      "env": {
        "AGENTFLOW_NETWORK": "inkMainnet",
        "OPERATOR_PRIVATE_KEY": "0x_OPTIONAL_FOR_WRITE_OPS"
      }
    }
  }
}
```

> **Security Note:** Omit `OPERATOR_PRIVATE_KEY` to run strictly in safe read-only / dry-run mode. Never pass a treasury master key — use only a bounded operator or session key.
