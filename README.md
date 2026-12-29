# AgentFlow — ERC-7579 Modular Smart Accounts & Liquidity Engine on Ink L2

[![Ink Sepolia](https://img.shields.io/badge/Ink%20Sepolia-763373-7c3aed)](https://explorer-sepolia.inkonchain.com)
[![Live Dashboard](https://img.shields.io/badge/Live%20Dashboard-agentflow--ink.vercel.app-06b6d4)](https://agentflow-ink.vercel.app)
[![Verified](https://img.shields.io/badge/Blockscout%20Verified-13%2F13-10b981)](deployments/inkSepolia-763373.json)
[![Tests](https://img.shields.io/badge/Tests-28%2F28%20Passing-10b981)](#testing)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**AgentFlow** is an **ERC-4337 + ERC-7579 + EIP-7702** modular smart account, autonomous DeFi execution, and gas-abstraction infrastructure built specifically for **AI Agents on Ink L2** (Mainnet `57073` & Sepolia `763373`).

Give autonomous AI agents bounded, verifiable on-chain autonomy — **without ever handing over a master private key or stranding bots with 0 ETH**.

---

## Core Architecture

| Layer | Contracts | Standards | Purpose |
| --- | --- | --- | --- |
| **Core Account** | `AgentFlowAccount.sol`, `AgentFlowAccountFactory.sol` | ERC-4337, ERC-7579, EIP-7702, ERC-7201 | Modular smart account with namespaced storage safe for both CREATE2 proxies & EIP-7702 EOAs |
| **Validators (Type 1)** | `ECDSAValidator.sol`, `SmartSessionsValidator.sol` | ERC-7579 Type 1, ERC-1271 | Master owner auth + scoped session keys (`transfer 0xa9059cbb`, `approve 0x095ea7b3`, usage caps, mandatory hard expiry) |
| **Executors (Type 2)** | `LiquidityGasExecutor.sol`, `AgentDeFiExecutor.sol` | ERC-7579 Type 2, ERC-4626, ERC-7802 | Slippage-protected DEX swaps, yield vault deposits, liquidity rebalancing, SuperchainERC20 bridging |
| **Fallback (Type 3)** | `AgentCallbackFallback.sol` | ERC-7579 Type 3, ERC-2771 | ERC-721 / ERC-1155 safe receiver callbacks & agent metadata routing |
| **Hook (Type 4)** | `SpendingLimitHook.sol` | ERC-7579 Type 4 | Rolling period-based ERC-20 & ETH caps, target/recipient whitelists, and `postCheck` balance-delta bypass protection |
| **Ink L2 Native** | `InkPaymasterAdapter.sol`, `EIP7702DelegationHelper.sol`, `AgentFlowSuperchainERC20.sol` | ERC-4337 Paymaster, EIP-7702, ERC-7802 | Gasless sponsored & stablecoin (USDC/USD₮0/USDG) gas payment, EOA delegation, native Superchain bridge (`0x4200...0028`) |
| **Revenue & Fee Tiers** | `AgentFlowFeeTierManager.sol`, `AgentFlowRevenueVault.sol` | Custom On-Chain Fee Engine | Bot-friendly tiered fees (**0.08% → 0.05% → 0.02%** swaps; **0.05% → 0.03% → 0.01%** yield/bridge) + 70/20/10 splitter |

---

## Live Verified Deployment — Ink Sepolia (`763373`)

All **13 contracts** are deployed and source-verified on Ink Sepolia Blockscout ([manifest](deployments/inkSepolia-763373.json)):

| Contract | Verified Address |
| --- | --- |
| `AgentFlowRevenueVault` | [`0x7f77ae0000A93180289D3b7B7cae081416c8619c`](https://explorer-sepolia.inkonchain.com/address/0x7f77ae0000A93180289D3b7B7cae081416c8619c#code) |
| `AgentFlowFeeTierManager` | [`0xB0054E234951be7E81e9c54f69DF49a84F01553B`](https://explorer-sepolia.inkonchain.com/address/0xB0054E234951be7E81e9c54f69DF49a84F01553B#code) |
| `AgentFlowAccount` (Implementation) | [`0x59E2040ac2D188d04eAf45eFc961955c9c72A73D`](https://explorer-sepolia.inkonchain.com/address/0x59E2040ac2D188d04eAf45eFc961955c9c72A73D#code) |
| `AgentFlowAccountFactory` | [`0x1e232f3346f85A183b74c8b1faBfD443CF1B5f47`](https://explorer-sepolia.inkonchain.com/address/0x1e232f3346f85A183b74c8b1faBfD443CF1B5f47#code) |
| `ECDSAValidator` | [`0xDDD8078FABb924aB4C88D79Da562F606c7dE099A`](https://explorer-sepolia.inkonchain.com/address/0xDDD8078FABb924aB4C88D79Da562F606c7dE099A#code) |
| `SmartSessionsValidator` | [`0x29e7e97D1632D58ADEdC7de15ADD5a49A811264c`](https://explorer-sepolia.inkonchain.com/address/0x29e7e97D1632D58ADEdC7de15ADD5a49A811264c#code) |
| `LiquidityGasExecutor` | [`0x65795a09589EA45FF9E775349736cBF31D841D7f`](https://explorer-sepolia.inkonchain.com/address/0x65795a09589EA45FF9E775349736cBF31D841D7f#code) |
| `AgentDeFiExecutor` | [`0x1B68a8e8B8B27bCE39f4900365B94A2a4b674bAC`](https://explorer-sepolia.inkonchain.com/address/0x1B68a8e8B8B27bCE39f4900365B94A2a4b674bAC#code) |
| `AgentCallbackFallback` | [`0x57Ec832faEF4235100E5CB3E6784bcB7a3Aa77f7`](https://explorer-sepolia.inkonchain.com/address/0x57Ec832faEF4235100E5CB3E6784bcB7a3Aa77f7#code) |
| `SpendingLimitHook` | [`0xaebcf68393e46D931520E5130D29777b1532a224`](https://explorer-sepolia.inkonchain.com/address/0xaebcf68393e46D931520E5130D29777b1532a224#code) |
| `InkPaymasterAdapter` | [`0x34d71457f84AdD255C676c379749E13706fa50F0`](https://explorer-sepolia.inkonchain.com/address/0x34d71457f84AdD255C676c379749E13706fa50F0#code) |
| `EIP7702DelegationHelper` | [`0x1Af859425E6643005C20574E25bC4E4f3A689bd5`](https://explorer-sepolia.inkonchain.com/address/0x1Af859425E6643005C20574E25bC4E4f3A689bd5#code) |
| `AgentFlowSuperchainERC20` (`afUSD`) | [`0x4013a20033Ca41AD121AbaE1fB59209c249f95A5`](https://explorer-sepolia.inkonchain.com/address/0x4013a20033Ca41AD121AbaE1fB59209c249f95A5#code) |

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

### 2. AI Agent MCP Server (`mcp-server/`)
Connect Claude Desktop, Cursor, Antigravity, or any MCP-compatible AI agent to live Ink L2 contracts with 10 built-in tools:
```bash
cd mcp-server
npm install
npm run build
npm run test:live
```
See [`mcp-server/README.md`](mcp-server/README.md) for JSON configuration.

### 3. Zero-Cost Web Control Center (`dashboard/`)
```bash
npm run dashboard
# Opens at http://127.0.0.1:4173 — or deploy to Vercel in 1 click using vercel.json
```

---

## Modular Documentation
- [Documentation Hub](docs/README.md)
- [01 — Modular Account Architecture (ERC-4337 & ERC-7579)](docs/01-modular-account-architecture.md)
- [02 — SmartSessions Specification](docs/02-smartsessions-spec.md)
- [03 — SpendingLimitHook Guardrails](docs/03-spending-limit-hook.md)
- [04 — Ink L2 Integration (Paymaster, EIP-7702 & SuperchainERC20)](docs/04-ink-l2-integration.md)
- [05 — Deployment & Operations Runbook](docs/05-deployment-and-operations.md)
