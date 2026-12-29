# Ink Ecosystem Map & Office Hours Submission Pack

Use the ready-made copy below when submitting **AgentFlow** to the Ink Ecosystem Directory or booking Ink Technical Office Hours at **https://docs.inkonchain.com**.

---

## 1. Ink Ecosystem Directory Submission Copy

**Project Name:** AgentFlow

**Tagline (Short — <80 chars):**
ERC-7579 Modular Smart Accounts & Gasless Liquidity Engine for AI Agents on Ink

**Category:** Account Abstraction / Infrastructure / AI Agents / DeFi

**One-Paragraph Description:**
AgentFlow is an ERC-4337, ERC-7579, and EIP-7702 modular smart account infrastructure built natively for autonomous AI agents on Ink L2. It combines scoped SmartSessions (`transfer`/`approve`, usage caps, hard expiry), defense-in-depth on-chain `SpendingLimitHook` guardrails (rolling period caps, whitelists, and `postCheck` balance-delta verification), gasless/stablecoin execution via Ink Paymaster, and native SuperchainERC20 (`ERC-7802`) cross-chain liquidity bridging — complete with an open-source MCP Server so any AI agent can operate safely on Ink in minutes.

**Key Live Proof Links (Ink Sepolia — Chain ID 763373):**
- **Live Dashboard:** `https://agentflow-ink.vercel.app`
- **GitHub Repository:** `https://github.com/abujahaleth/agentflow-ink`
- **Verified Smart Account Implementation:** `https://explorer-sepolia.inkonchain.com/address/0x59E2040ac2D188d04eAf45eFc961955c9c72A73D#code`
- **Verified Account Factory:** `https://explorer-sepolia.inkonchain.com/address/0x1e232f3346f85A183b74c8b1faBfD443CF1B5f47#code`
- **Verified SmartSessions Validator:** `https://explorer-sepolia.inkonchain.com/address/0x29e7e97D1632D58ADEdC7de15ADD5a49A811264c#code`
- **Verified SpendingLimitHook:** `https://explorer-sepolia.inkonchain.com/address/0xaebcf68393e46D931520E5130D29777b1532a224#code`
- **Live End-to-End Agent Account & Transactions:** `https://explorer-sepolia.inkonchain.com/address/0xD082de7E1Ca3Cd7a47388565eA645CCDF4D1F6e3`
- **Live Protocol Revenue Vault Distribution Tx:** `https://explorer-sepolia.inkonchain.com/tx/0x6bd81d47521b4f6f63bbe8c851d99c6ba1c196cf93e9d15d4686eb4dd74b47d7`

---

## 2. Ink Technical Office Hours Agenda (15-Min Call)

> Hi Ink team — we built **AgentFlow**, an open-source ERC-7579 + EIP-7702 smart account & MCP infrastructure for autonomous AI agents, already live and 13/13 verified on Ink Sepolia (`763373`).
>
> **Topics we'd love to cover in 15 minutes:**
> 1. Integrating directly with Ink Public Paymaster (`0xFd1Ee688E0aC5905c28a0b99316E451beEc650d0`) and EntryPoint v0.8 for USDC/USD₮0/USDG agent gas sponsorship on Mainnet (`57073`).
> 2. Recommended DEX router & ERC-4626 yield vault partners on Ink Mainnet for our `AgentDeFiExecutor`.
> 3. Listing AgentFlow on the Ink Ecosystem Map ahead of our Ink Mainnet launch.

---

## 3. Launch Post Draft (X / Ink Discord `#builders`)

> Built **AgentFlow** on @inkonchain — ERC-7579 + EIP-7702 modular smart accounts built specifically for autonomous AI agents.
>
> Why agents need this:
> - **SmartSessions:** Scoped `transfer`/`approve` keys with usage limits & mandatory hard expiry
> - **SpendingLimitHook:** Rolling daily caps + whitelists + `postCheck` balance-delta guard
> - **0 ETH UX:** Ink Paymaster (sponsored + stablecoin gas)
> - **SuperchainERC20:** Native ERC-7802 cross-chain liquidity bridging
> - **Plug-and-Play MCP Server:** 10 tools ready for Claude, Cursor, Gemini & custom bots
> - **Bot-Friendly Tiered Fees:** 0.08% -> 0.05% -> 0.02% as agent volume scales
>
> All 13 contracts are live & verified on Ink Sepolia (`763373`).
> Live Control Center: https://agentflow-ink.vercel.app
> GitHub Repo: https://github.com/abujahaleth/agentflow-ink
