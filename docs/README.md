# AgentFlow Modüler Teknik Dökümantasyonu

Bu dökümantasyon seti, **AgentFlow** ERC-7579 modüler akıllı hesap altyapısının her katmanını bağımsız ve okunabilir teknik modüller halinde belgeler.

## Dökümantasyon Haritası

| # | Modül | Kapsam | İlgili Kaynak Dosyaları |
| --- | --- | --- | --- |
| **01** | [Modüler Hesap Mimarisi](01-modular-account-architecture.md) | ERC-4337 + ERC-7579 çekirdek mimarisi, 4 modül tipi, `ModeCode`, nonce yönlendirmesi, ERC-7201 depolama izolasyonu | `contracts/core/AgentFlowAccount.sol`, `AgentFlowAccountFactory.sol`, `ModeLib.sol`, `ExecutionLib.sol` |
| **02** | [SmartSessions Spesifikasyonu](02-smartsessions-spec.md) | Hedef kontrat kısıtlaması, `transfer` (`0xa9059cbb`) & `approve` (`0x095ea7b3`) seçicileri, kullanım limitleri, hard expiry ve iptal akışı | `contracts/modules/validators/SmartSessionsValidator.sol`, `sdk/smartSessions.ts` |
| **03** | [SpendingLimitHook Spesifikasyonu](03-spending-limit-hook.md) | Token & ETH dönem bazlı harcama limitleri, hedef/alıcı whitelist, `preCheck`/`postCheck` çift katmanlı doğrulama | `contracts/modules/hooks/SpendingLimitHook.sol`, `sdk/spendingLimit.ts` |
| **04** | [Ink L2 Entegrasyonu](04-ink-l2-integration.md) | Ink Mainnet (`57073`) & Sepolia (`763373`), Ink Paymaster (sponsorlu & ERC-20 gas), EIP-7702 EOA yükseltmesi, SuperchainERC20 (`ERC-7802`) | `contracts/ink/*`, `LiquidityGasExecutor.sol`, `sdk/config/inkNetworks.ts`, `sdk/inkPaymaster.ts`, `sdk/superchainBridge.ts` |
| **05** | [Dağıtım ve Operasyon Kılavuzu](05-deployment-and-operations.md) | Kurulum, derleme, 17 uçtan uca test, Ink Sepolia/Mainnet dağıtımı, üretim güvenlik kontrol listesi | `hardhat.config.ts`, `scripts/deploy.ts`, `test/*.test.ts` |

## Mimari Bağımlılık Akışı

```mermaid
flowchart TD
    EOA["Ajan / Sahip EOA (EIP-7702 veya Proxy)"] --> EP["ERC-4337 EntryPoint v0.7 / v0.8"]
    PM["Ink Paymaster (Sponsored / USDC-USD₮0-USDG)"] --> EP
    EP --> ACC["AgentFlowAccount (ERC-7579 + ERC-7201)"]

    ACC --> V1["Type 1: ECDSAValidator"]
    ACC --> V2["Type 1: SmartSessionsValidator"]
    ACC --> EX["Type 2: LiquidityGasExecutor"]
    ACC --> FB["Type 3: AgentCallbackFallback"]
    ACC --> HK["Type 4: SpendingLimitHook"]

    EX --> BRIDGE["OP Stack SuperchainTokenBridge (0x4200...0028)"]
    BRIDGE --> ERC7802["AgentFlowSuperchainERC20 (ERC-7802)"]
    V2 -. "0xa9059cbb / 0x095ea7b3" .-> ERC7802
    HK -. "preCheck & postCheck" .-> ACC
```
