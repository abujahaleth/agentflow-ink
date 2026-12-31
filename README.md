# AgentFlow — Multi-Chain DEX Swap Aggregator, ERC-7579 Smart Accounts & AI Agent MCP (`Ink · Base · Arbitrum · OP`)

[![Chains](https://img.shields.io/badge/Multi--Chain-Ink%20%7C%20Base%20%7C%20Arbitrum%20%7C%20OP-7c3aed)](https://agentflow-ink.vercel.app)
[![Live App](https://img.shields.io/badge/Live%20Swap%20%26%20Control%20Center-agentflow--ink.vercel.app-06b6d4)](https://agentflow-ink.vercel.app)
[![Verified](https://img.shields.io/badge/Ink%20Verified-13%2F13-10b981)](deployments/inkMainnet-57073.json)
[![Tests](https://img.shields.io/badge/Tests-28%2F28%20Passing-10b981)](#quick-start)
[![Official MCP Registry](https://img.shields.io/badge/MCP%20Registry-v1.3.1%20Live-10b981)](https://registry.modelcontextprotocol.io/v0/servers?search=agentflow-ink)
[![Glama MCP Server](https://glama.ai/mcp/servers/abujahaleth/agentflow-ink/badges/score.svg)](https://glama.ai/mcp/servers/abujahaleth/agentflow-ink)
[![Glama MCP Connector](https://glama.ai/mcp/connectors/io.github.abujahaleth/agentflow-ink/badges/score.svg)](https://glama.ai/mcp/connectors/io.github.abujahaleth/agentflow-ink)
[![Listed on mcpservers.org](https://mcpservers.org/badge.svg)](https://mcpservers.org/servers/abujahaleth/agentflow-ink)
[![Grok Build Directory](https://img.shields.io/badge/Grok%20Build-Published-7c3aed)](https://grok-build.directory/plugins/agentflow-1)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**AgentFlow (`v1.3.1`)** is a live **Multi-Chain DEX Swap Aggregator** across **Ink (`57073`), Base (`8453`), Arbitrum One (`42161`), and OP Mainnet (`10`)**, combined with **ERC-4337 + ERC-7579 + EIP-7702** modular smart accounts (13/13 verified on Ink Mainnet) and a **Zero-Setup MCP Server** for autonomous AI agents.

Execute **1-click Native `ETH` & ERC-20 swaps** (`ETH`, `USDC`, `USDC.e`, `USDT`/`USD₮0`, `WETH`, `kBTC`/`cbBTC`/`WBTC`, `AERO`, `ARB`, `OP`) at **0.08% → 0.02%** (10x cheaper than MetaMask's `0.875%`), and give autonomous AI agents bounded, verifiable on-chain autonomy — **without ever handing over a master private key or stranding bots with 0 ETH**.

---

## Core Architecture

| Layer | Contracts | Standards | Purpose |
| --- | --- | --- | --- |
| **Core Account** | `AgentFlowAccount.sol`, `AgentFlowAccountFactory.sol` | ERC-4337, ERC-7579, EIP-7702, ERC-7201 | Modular smart account with namespaced storage safe for both CREATE2 proxies & EIP-7702 EOAs |
| **Validators (Type 1)** | `ECDSAValidator.sol`, `SmartSessionsValidator.sol` | ERC-7579 Type 1, ERC-1271 | Master owner auth + scoped session keys (`transfer 0xa9059cbb`, `approve 0x095ea7b3`, usage caps, mandatory hard expiry) |
| **Executors (Type 2)** | `LiquidityGasExecutor.sol`, `AgentDeFiExecutor.sol` | ERC-7579 Type 2, ERC-4626, ERC-7802 | Slippage-protected DEX swaps, yield vault deposits, liquidity rebalancing, SuperchainERC20 bridging |
| **Fallback (Type 3)** | `AgentCallbackFallback.sol` | ERC-7579 Type 3, ERC-2771 | ERC-721 / ERC-1155 safe receiver callbacks & agent metadata routing |
| **Hook (Type 4)** | `SpendingLimitHook.sol` | ERC-7579 Type 4 | Rolling period-based ERC-20 & ETH caps, target/recipient whitelists, and `postCheck` balance-delta bypass protection |
| **Ink L2 Native** | `InkPaymasterAdapter.sol`, `EIP7702DelegationHelper.sol`, `AgentFlowSuperchainERC20.sol` | ERC-4337 Paymaster, EIP-7702, ERC-7802 | Ink Public Paymaster (`0xFd1Ee688...50d0`) + custom adapter, EOA delegation, native Superchain bridge (`0x4200...0028`) |
| **Revenue & Fee Tiers** | `AgentFlowFeeTierManager.sol`, `AgentFlowRevenueVault.sol` | Custom On-Chain Fee Engine | Bot-friendly tiered fees (**0.08% → 0.05% → 0.02%** swaps; **0.05% → 0.03% → 0.01%** yield/bridge) |

---

## Live Verified Deployment — Ink Mainnet (`57073`)

All **13 production contracts** are live and source-verified on Ink Mainnet Blockscout ([manifest](deployments/inkMainnet-57073.json)):

| Contract | Verified Ink Mainnet Address |
| --- | --- |
| `AgentFlowRevenueVault` | [`0xea81648C5f87eca9e038779fcdB7633bBDb9bbE8`](https://explorer.inkonchain.com/address/0xea81648C5f87eca9e038779fcdB7633bBDb9bbE8#code) |
| `AgentFlowFeeTierManager` | [`0xf45EE71D7d2E7C863CEC172C77c4531a0Da0D11C`](https://explorer.inkonchain.com/address/0xf45EE71D7d2E7C863CEC172C77c4531a0Da0D11C#code) |
| `AgentFlowAccount` (Implementation) | [`0xC2d3b29FF99FA6Ee401086F1e31574fB075AF918`](https://explorer.inkonchain.com/address/0xC2d3b29FF99FA6Ee401086F1e31574fB075AF918#code) |
| `AgentFlowAccountFactory` | [`0x15a4493Df8F7b815F118Fe381f5Ba4c3D2f9Fa82`](https://explorer.inkonchain.com/address/0x15a4493Df8F7b815F118Fe381f5Ba4c3D2f9Fa82#code) |
| `ECDSAValidator` | [`0xAEFA8A8722616C6d5Cdd8725C42CFF56AFD6b422`](https://explorer.inkonchain.com/address/0xAEFA8A8722616C6d5Cdd8725C42CFF56AFD6b422#code) |
| `SmartSessionsValidator` | [`0x0628FC492FAf3C0d2bc87fe31AB7De111a9c2986`](https://explorer.inkonchain.com/address/0x0628FC492FAf3C0d2bc87fe31AB7De111a9c2986#code) |
| `LiquidityGasExecutor` | [`0xAed71323A6684880834C4c08C2C4349F59c5ca77`](https://explorer.inkonchain.com/address/0xAed71323A6684880834C4c08C2C4349F59c5ca77#code) |
| `AgentDeFiExecutor` | [`0x995139624a1AA422E15Fcd6b500662F721F45140`](https://explorer.inkonchain.com/address/0x995139624a1AA422E15Fcd6b500662F721F45140#code) |
| `AgentCallbackFallback` | [`0xE6ACcc82503047Bfd0D01bafBA05269B54b2e893`](https://explorer.inkonchain.com/address/0xE6ACcc82503047Bfd0D01bafBA05269B54b2e893#code) |
| `SpendingLimitHook` | [`0xc06AcC7ECA369cA0Fb0aeCe84386d260EE9394aA`](https://explorer.inkonchain.com/address/0xc06AcC7ECA369cA0Fb0aeCe84386d260EE9394aA#code) |
| `InkPaymasterAdapter` | [`0x49054b529e76a44Aab4ea192F7166E18709E8065`](https://explorer.inkonchain.com/address/0x49054b529e76a44Aab4ea192F7166E18709E8065#code) |
| `EIP7702DelegationHelper` | [`0xF48AA7FeD47B595a8799E4fA9b00c32ac98d2559`](https://explorer.inkonchain.com/address/0xF48AA7FeD47B595a8799E4fA9b00c32ac98d2559#code) |
| `AgentFlowSuperchainERC20` (`afUSD`) | [`0xb1568Fc49ad00f1e44EFB1De654f658A9b29e953`](https://explorer.inkonchain.com/address/0xb1568Fc49ad00f1e44EFB1De654f658A9b29e953#code) |
| **Live 5-Module Genesis Agent Account** | [`0xD265F4825Ed20E4eEA24317a8Bc33075948E2698`](https://explorer.inkonchain.com/address/0xD265F4825Ed20E4eEA24317a8Bc33075948E2698) ([Deploy Tx](https://explorer.inkonchain.com/tx/0x089eda89b8ea39b89c329785d8379a5e948c8c5b21a41c5c5af6762c972a216f)) |

---

## Quick Start

### 1. Contracts & Test Suite (28 Passing Tests)
```bash
npm install
npm run compile
npm run typecheck
npm test
npm run agent:demo
```

### 2. AI Agent MCP Server — 4-Chain Live Multi-DEX Routing & Prices (`Ink · Base · Arbitrum · OP`)
Connect Claude Desktop, Cursor, Antigravity, or any MCP-compatible AI agent with zero setup via our hosted Streamable HTTP endpoint (**7 tools**) — supporting **`chain: "ink" | "base" | "arbitrum" | "optimism"`** for live token prices, 1-click Native `ETH` & ERC-20 multi-DEX quotes, and ready swap calldata:

- **Remote MCP Endpoint (No Auth Required):** `https://agentflow-ink.vercel.app/api/mcp`
- **AI Catalog Manifest:** `https://agentflow-ink.vercel.app/.well-known/ai-catalog.json`
- **1-Click Install:** [Add to Cursor](cursor://anysphere.cursor-deeplink/mcp/install?name=agentflow&config=eyJ1cmwiOiJodHRwczovL2FnZW50Zmxvdy1pbmsudmVyY2VsLmFwcC9hcGkvbWNwIn0=) · [Add to VS Code](vscode:mcp/install?%7B%22name%22%3A%22agentflow%22%2C%22type%22%3A%22http%22%2C%22url%22%3A%22https%3A%2F%2Fagentflow-ink.vercel.app%2Fapi%2Fmcp%22%7D)

```json
{
  "mcpServers": {
    "agentflow-ink": {
      "url": "https://agentflow-ink.vercel.app/api/mcp"
    }
  }
}
```

Or run the full **13-tool** local stdio server (see [`mcp-server/README.md`](mcp-server/README.md)):
```bash
cd mcp-server
npm install
npm run build
```

### 3. Open-Source Multi-Chain Autonomous DCA Bot (`examples/ink-dca-bot/`)
Run a live multi-DEX price quote dry-run (`$0` gas) or schedule automated guarded DCA swaps across **Ink, Base, Arbitrum, and Optimism**:
```bash
npm run bot:dca
# Custom chain & pair (Native ETH or ERC-20):
node examples/ink-dca-bot/index.mjs --chain base --in ETH --out USDC --amount 0.05
node examples/ink-dca-bot/index.mjs --chain arbitrum --in USDC --out WBTC --amount 100
node examples/ink-dca-bot/index.mjs --chain optimism --in ETH --out OP --amount 0.05
```

#### Try & Inspect on Glama
Browse AgentFlow's MCP listing, review server metadata, and test tools online via [Glama MCP Directory](https://glama.ai/mcp/servers/abujahaleth/agentflow-ink) or [MCP Inspector](https://glama.ai/mcp/inspector):

[![AgentFlow Ink MCP server](https://glama.ai/mcp/servers/abujahaleth/agentflow-ink/badges/card.svg)](https://glama.ai/mcp/servers/abujahaleth/agentflow-ink)

### 3. Live Control Center (`dashboard/`)
- Production URL: **https://agentflow-ink.vercel.app**
- Local preview: `npm run dashboard`

---

## Modular Documentation
- [Documentation Hub](docs/README.md)
- [01 — Modular Account Architecture (ERC-4337 & ERC-7579)](docs/01-modular-account-architecture.md)
- [02 — SmartSessions Specification](docs/02-smartsessions-spec.md)
- [03 — SpendingLimitHook Guardrails](docs/03-spending-limit-hook.md)
- [04 — Ink L2 Integration (Paymaster, EIP-7702 & SuperchainERC20)](docs/04-ink-l2-integration.md)
- [05 — Deployment & Operations Runbook](docs/05-deployment-and-operations.md)
