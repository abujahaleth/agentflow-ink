# AgentFlow MCP Server (`@agentflow/mcp-server`)

AI ajanlarının (Claude Desktop, Cursor, Antigravity, Gemini/OpenAI ajanları, ElizaOS vb.) **Ink L2** üzerindeki doğrulanmış **AgentFlow ERC-7579** akıllı hesaplarına, harcama limitlerine, kademeli düşük komisyon motoruna (`8/5/2 bps`) ve `AgentFlowRevenueVault` gelir kasasına doğrudan bağlanmasını sağlayan **Model Context Protocol (MCP)** sunucusudur.

---

## Sunulan 10 Canlı Araç (MCP Tools)

| Araç Adı | Tip | Açıklama |
| --- | :---: | --- |
| `agentflow_get_network_status` | Okuma | Canlı Ink blok numarası, gas fiyatı, 3 kademeli komisyon tablosu ve 13 doğrulanmış kontrat adresi |
| `agentflow_get_account_info` | Okuma | Ajan hesabının ETH/token bakiyesi, kurulu ERC-7579 modülleri, kalan günlük limiti, aktif VIP kademesi ve EIP-7702 durumu |
| `agentflow_get_revenue_stats` | Okuma | `AgentFlowRevenueVault`, `LiquidityGasExecutor` ve `InkPaymasterAdapter` üzerinde biriken ve dağıtılan canlı gelir istatistikleri |
| `agentflow_quote_fee` | Okuma | Bir ajan hesabı için canlı indirimli komisyon ve net tutar önizlemesi |
| `agentflow_create_agent_account` | Yazma | Tek işlemde 4 modüllü (ECDSA + SmartSessions + Executors + SpendingLimitHook) yeni ERC-7579 ajan hesabı açar |
| `agentflow_rebalance_liquidity` | Yazma | Harcama limiti + otomatik hacim kademeli komisyon ile likidite kaydırır |
| `agentflow_execute_swap` | Yazma | Slippage korumalı DeFi swap yürütür ve komisyonu anında `AgentFlowRevenueVault`'a aktarır |
| `agentflow_deposit_yield` | Yazma | Boştaki ajan sermayesini ERC-4626 Yield Vault'a yatırır |
| `agentflow_bridge_superchain` | Yazma | OP Stack `SuperchainTokenBridge` (`0x4200...0028`) üzerinden çapraz zincir `SuperchainERC20` transferi yapar |
| `agentflow_distribute_revenue` | Sahip | Biriken komisyonları kasaya çeker ve 70/20/10 oranında otomatik dağıtır |

---

## Kurulum & Derleme

```powershell
cd c:\Gemini_Kanal_Fabrikasi\agentflow\mcp-server
npm install
npm run build
npm run test:live
```

## AI Ajanlarına Bağlama (Claude Desktop / Cursor / Antigravity MCP Config)

```json
{
  "mcpServers": {
    "agentflow-ink": {
      "command": "node",
      "args": ["C:/Gemini_Kanal_Fabrikasi/agentflow/mcp-server/dist/index.js"],
      "env": {
        "AGENTFLOW_NETWORK": "inkSepolia",
        "OPERATOR_PRIVATE_KEY": "0x_OPTIONAL_FOR_WRITE_OPS"
      }
    }
  }
}
```

> **Güvenlik Notu:** `OPERATOR_PRIVATE_KEY` verilmezse sunucu otomatik olarak **salt-okunur (read-only)** modda güvenli biçimde çalışır. Yazma araçları için ana kasa anahtarı yerine yalnızca yetkili **operatör** veya **oturum** anahtarı kullanın.
