# 05 — Dağıtım, Test ve Operasyon Kılavuzu

Bu kılavuz; AgentFlow kontratlarının derlenmesi, test edilmesi ve Ink Sepolia (`763373`) ile Ink Mainnet (`57073`) ağlarına güvenli dağıtımı için operasyonel adımları içerir.

---

## 1. Ortam Kurulumu ve Derleme

Gereksinimler: **Node.js >= 20** (v24 ile doğrulandı) ve **npm**.

```powershell
cd agentflow
npm install
npm run compile
npm run typecheck
```

Solidity derleyici ayarları (`hardhat.config.ts`):
- **Derleyici:** `0.8.28`
- **EVM Hedefi:** `cancun`
- **Optimizasyon:** `viaIR: true`, `runs: 200`

---

## 2. Test Paketi (28 Otomatik Test)

```powershell
npm test
npm run agent:demo
```

| Test Dosyası | Kapsam |
| --- | --- |
| `test/AgentFlowModularAccount.test.ts` | CREATE2 deterministik adres, ERC-7579 `supportsModule(1..4)`, ECDSA UserOp (single & batch), ERC-1271, Executor, ERC-2771 Fallback, `EXECTYPE_TRY` |
| `test/SmartSessions.test.ts` | `transfer` (`0xa9059cbb`) & `approve` (`0x095ea7b3`) oturumu, aksiyon & toplam kullanım limitleri, izinsiz hedef/seçici/delegatecall/admin engeli, hard expiry ve anlık `revokeSession` |
| `test/SpendingLimitHook.test.ts` | ERC-20 ve ETH dönem limitleri, zaman ilerlemesiyle dönem sıfırlama, hedef & alıcı whitelist, `approve(0)` istisnası, `delegatecall` engeli, `postCheck` köprü yakım yakalama |
| `test/InkL2Integration.test.ts` | Ink Mainnet (`57073`) & Sepolia (`763373`) SDK konfigürasyonu, Paymaster Sponsorlu + ERC-20 Stablecoin gas modları, EIP-7702 `0x05` digest & `0xef0100` delegasyon + EOA bootstrap, SuperchainERC20 (`ERC-7802`) köprüleme |
| `test/ProtocolFeesAndE2E.test.ts` | `LiquidityGasExecutor` & `InkPaymasterAdapter` komisyon kesimi, `MAX_FEE_BPS` sınırı, `onlyOwner` yetki & çekim kontrolleri |
| `test/RevenueEngineAndDeFi.test.ts` | `AgentDeFiExecutor` (DEX Swap + ERC-4626 Yield Vault + circuit breaker), `AgentFlowRevenueVault` (70/20/10 gelir paylaşımı) |
| `test/VolumeFeeTiers.test.ts` | `AgentFlowFeeTierManager` sürümden kazanma kademeleri (Tier 0 `8/5 bps` → Tier 1 `5/3 bps` → Tier 2 `2/1 bps`), VIP indirim, `maxSponsoredGasWei` anti-spam koruması |

---

## 3. Ink Sepolia & Ink Mainnet Dağıtımı

1. `.env.example` dosyasını `.env` olarak kopyalayın ve dağıtıcı özel anahtarını (`DEPLOYER_PRIVATE_KEY`) ekleyin.
2. Önce **Ink Sepolia (`763373`)** üzerinde dağıtım ve doğrulama yapın:
   ```powershell
   npm run deploy:ink-sepolia
   ```
3. Üretim için **Ink Mainnet (`57073`)** dağıtımını çalıştırın:
   ```powershell
   npm run deploy:ink-mainnet
   ```

`scripts/deploy.ts` ağın `chainId` değerini otomatik algılar:
- `57073` / `763373` üzerinde kanonik **EntryPoint v0.8 (`0x4337084D9E255Ff0702461CF8895CE9E3b5Ff108`)** ve **`SuperchainTokenBridge` (`0x4200000000000000000000000000000000000028`)** adreslerine bağlanır.
- Yerel Hardhat (`31337`) ağında test için `MockEntryPoint` dağıtır.

---

## 4. Üretim Güvenlik Kontrol Listesi

- [ ] `InkPaymasterAdapter.sponsorSigner` adresi bir HSM/KMS imzalayıcısına atanmalı; dağıtıcı EOA anahtarı üretimde sponsor olarak bırakılmamalıdır.
- [ ] `InkPaymasterAdapter` kontratına EntryPoint üzerinde yeterli ETH depozitosu yatırılmalı (`deposit()`) ve düşük bakiye alarmı kurulmalıdır.
- [ ] Her ajan oturumu (`SmartSessionsValidator`) için mümkün olan en kısa `validUntil` (hard expiry) ve sıkı `maxTotalUses` değerleri seçilmelidir.
- [ ] `SpendingLimitHook` üzerinde üretimde `whitelistEnabled = true` tutulmalı; yalnızca doğrulanmış token, havuz, Paymaster ve `SuperchainTokenBridge` adresleri beyaz listeye alınmalıdır.
- [ ] Tüm kontratlar Ink Blockscout (`explorer.inkonchain.com` / `explorer-sepolia.inkonchain.com`) üzerinde kaynak kod doğrulamasından geçirilmelidir.
