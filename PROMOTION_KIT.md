# AgentFlow — Zero-Budget Launch & Distribution Kit (Ink Mainnet 57073)

Everything below is ready to copy & paste. All links point to live, verified **Ink Mainnet (`57073`)** production assets:
- **Live Control Center:** https://agentflow-ink.vercel.app
- **GitHub Repo:** https://github.com/abujahaleth/agentflow-ink
- **Verified Mainnet Contracts:** 13/13 `exact_match` on Sourcify v2 (Chain 57073)

---

## 1. X (Twitter) Launch Thread (4 Posts)

### Post 1/4 (Hook)
> AI agents shouldn't hold master private keys — and they shouldn't halt with 0 ETH.
>
> Today we're launching **AgentFlow** LIVE on @inkonchain Mainnet (`57073`):
> ERC-7579 + EIP-7702 modular smart accounts + MCP server built specifically for autonomous AI agents.
>
> Live Control Center: https://agentflow-ink.vercel.app
> Open-source repo: https://github.com/abujahaleth/agentflow-ink

### Post 2/4 (Security Guardrails)
> What makes AgentFlow safe for real agent capital?
>
> - **SmartSessions:** Scoped `transfer` (`0xa9059cbb`) & `approve` (`0x095ea7b3`) session keys with per-action usage limits & mandatory hard expiry
> - **SpendingLimitHook:** Rolling 24h token/ETH caps, target & recipient whitelists, and `postCheck` balance-delta verification (blocks indirect bridge/router drain bypasses)
> - **EIP-7702 ready:** ERC-7201 namespaced storage

### Post 3/4 (Bot-Friendly Economics & Native Ink Stack)
> Built for high-frequency bot scale on Ink L2:
>
> - **0 ETH UX:** Native Ink Public Paymaster (`0xFd1Ee688...50d0`) support
> - **SuperchainERC20 (`ERC-7802`):** Native cross-chain liquidity bridging via `0x4200...0028`
> - **Volume-Tiered Low Fees:**
>   - Standard (`$0+`): 0.08% swap · 0.05% yield/bridge
>   - Pro Bot (`$50k+`): 0.05% swap · 0.03% yield/bridge
>   - Whale Bot (`$500k+`): 0.02% swap · 0.01% yield/bridge

### Post 4/4 (Plug-and-Play MCP for AI Agents)
> Any Claude, Cursor, Gemini, or custom AI bot can connect in 60 seconds using our built-in **10-tool MCP Server** (`mcp-server/`).
>
> All 13 Ink Mainnet contracts are live & `exact_match` verified (28/28 tests passing).
>
> Try the live Mainnet dashboard & inspect every contract:
> https://agentflow-ink.vercel.app
> https://github.com/abujahaleth/agentflow-ink

---

## 2. Ink Discord (`#builders` / `#showcase`) Post

> **AgentFlow is now LIVE on Ink Mainnet (`57073`)!**
>
> We built an open-source **ERC-4337 + ERC-7579 + EIP-7702** modular smart account & DeFi execution infrastructure specifically for autonomous AI agents on Ink:
> - **4 ERC-7579 Module Types:** `ECDSAValidator`, `SmartSessionsValidator` (`0xa9059cbb` / `0x095ea7b3`, usage limits & hard expiry), `LiquidityGasExecutor` (SuperchainERC20 `ERC-7802` bridge + Ink Public Paymaster), `AgentDeFiExecutor` (slippage-protected swaps + ERC-4626 yield vaults), `AgentCallbackFallback` (ERC-2771), and `SpendingLimitHook` (rolling period caps + whitelists + `postCheck` delta guard).
> - **Bot-Friendly Volume Fee Tiers:** 0.08% → 0.05% → 0.02% swaps; 0.05% → 0.03% → 0.01% yield & bridges.
> - **10-Tool MCP Server:** Ready for Claude, Cursor, Gemini & ElizaOS agents.
> - **13/13 Contracts Verified (`exact_match`)** + 28/28 automated tests passing.
>
> Live Mainnet Control Center: https://agentflow-ink.vercel.app
> GitHub: https://github.com/abujahaleth/agentflow-ink
>
> Would love feedback from fellow Ink builders & bot devs!

---

## 3. Free MCP Agent Directories (Submit `https://github.com/abujahaleth/agentflow-ink`)

1. **Smithery.ai:** https://smithery.ai/new *(Paste `https://github.com/abujahaleth/agentflow-ink` — `smithery.yaml` + `Dockerfile` are already included!)*
2. **Glama.ai MCP Directory:** https://glama.ai/mcp/servers *(Click "Add Server" → paste GitHub URL)*
3. **PulseMCP:** https://www.pulsemcp.com/submit *(Paste GitHub URL + description)*
4. **Awesome MCP Servers (GitHub PR):** https://github.com/punkpeye/awesome-mcp-servers *(Add AgentFlow under Web3 / Finance)*

---

## 4. Reddit (`r/ethdev`) Technical Post Title & Body

**Title:** `We built & deployed an open-source ERC-7579 + EIP-7702 modular smart account & MCP server for AI agents on Ink L2 (13 contracts, 28 tests)`

**Body:**
> Sharing our open-source architecture for giving autonomous AI agents bounded on-chain execution on OP Stack / Ink Mainnet (`57073`) without handing over master keys:
>
> - **ERC-7201 Namespaced Storage** in `AgentFlowAccount.sol` so the exact same singleton works as both a CREATE2 proxy and an EIP-7702 EOA delegation target.
> - **SmartSessionsValidator** enforcing target contract, `transfer`/`approve` selectors, per-action + total usage caps, mandatory `validUntil` hard expiry (packed into ERC-4337 `validationData`), and blocking `DELEGATECALL` / admin escalation.
> - **Defense-in-Depth SpendingLimitHook:** `preCheck()` enforces whitelists and calldata spend while crediting `accountedOutflow` (avoiding double-count on same-batch `approve` + `swap`), and `postCheck()` catches indirect balance drains like `SuperchainTokenBridge.sendERC20` (`ERC-7802`).
> - **10-Tool MCP Server** + **Static Control Center**: https://agentflow-ink.vercel.app
>
> Repo (MIT): https://github.com/abujahaleth/agentflow-ink
> Happy to discuss ERC-7579 / EIP-7702 security edge cases!
