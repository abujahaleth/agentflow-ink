# 03 — Zincir Üstü Harcama Limitleri (`SpendingLimitHook`)

`SpendingLimitHook` (`contracts/modules/hooks/SpendingLimitHook.sol`), `AgentFlowAccount` üzerindeki tüm `execute` ve `executeFromExecutor` çağrılarını çevreleyen **ERC-7579 Type 4 Global Hook** modülüdür. SmartSessions anahtarları, Executor otomasyonları ve ana sahip yürütmelerinin tamamı bu zincir üstü güvenlik bariyerinden geçer.

---

## 1. Veri Modeli ve Kurallar

### Dönem Bazlı Token & ETH Limitleri (`TokenLimitState`)

- `token == address(0)` → **Native ETH** (`NATIVE_TOKEN`)
- `token == <ERC20 adresi>` → İlgili **ERC-20 / SuperchainERC20** token'ı

```solidity
struct TokenLimitState {
    uint256 limit;          // Dönem başına izin verilen maksimum harcama
    uint256 spent;          // Mevcut dönemde harcanan kümülatif tutar
    uint48 periodDuration;  // Dönem süresi (saniye; örn. 86400 = 24 saat)
    uint48 periodStart;     // Aktif dönemin başlangıç zaman damgası
    bool enabled;           // Limit aktiflik bayrağı
}
```

**Dönem Sıfırlama Kuralı:**
`block.timestamp >= periodStart + periodDuration` koşulu sağlandığı anda `periodStart = uint48(block.timestamp)` ve `spent = 0` olarak güncellenir; yeni dönem bütçesi otomatik açılır.

### İki Boyutlu Whitelist Kontrolü

`whitelistEnabled[account] == true` olduğunda her çağrıda iki ayrı beyaz liste denetlenir:

1. **Hedef Kontrat Whitelist (`whitelistedTargets`):** Çağrılan `target` adresi (token kontratı, köprü kontratı veya ETH alıcısı) listede olmalıdır; aksi halde `TargetNotWhitelisted(target)` ile geri alınır.
2. **Alıcı / Harcayıcı Whitelist (`whitelistedRecipients`):**
   - Native ETH gönderiminde `target`
   - `transfer(to, amount)` (`0xa9059cbb`) çağrısında `to`
   - `approve(spender, amount)` (`0x095ea7b3`) çağrısında `spender` (yalnızca `amount > 0` ise; `approve(spender, 0)` yetki iptali her zaman serbesttir ve bütçe tüketmez)
   - `transferFrom(from, to, amount)` (`0x23b872dd`) çağrısında `to`

---

## 2. Çift Katmanlı Koruma: `preCheck` + `postCheck`

Yalnızca calldata incelemesi yapan geleneksel hook'lar, `SuperchainTokenBridge.sendERC20(...)` veya özel DEX router fonksiyonları gibi **dolaylı bakiye çıkışları** ile atlatılabilir. `SpendingLimitHook` bunu çift katmanlı doğrulama ile kapatır:

```mermaid
flowchart LR
    A["preCheck()"] --> B["İzlenen token & ETH bakiyelerini kaydet (balanceBefore)"]
    B --> C["Whitelist + transfer/approve/transferFrom/ETH calldata kontrolü"]
    C --> D["accountedOutflow kaydet & bütçeden düş"]
    D --> E["Hedef Çağrıyı Yürüt"]
    E --> F["postCheck(hookData)"]
    F --> G{"actualDelta > accountedOutflow?"}
    G -- "Evet (örn. bridge burn)" --> H["Farkı (actualDelta - accountedOutflow) dönem limitinden düş / aşarsa REVERT"]
    G -- "Hayır" --> I["İşlem Onaylandı"]
```

- **Çift sayım yok:** Doğrudan `transfer` ile düşülen tutar `accountedOutflow` olarak işaretlendiği için `postCheck` aynı tutarı ikinci kez düşmez.
- **Atlatma yok:** `SuperchainTokenBridge.sendERC20` çağrısı token'ı `crosschainBurn` ile yaktığında, `balanceBefore - balanceAfter` farkı `postCheck` tarafından yakalanır ve dönem limiti aşılırsa tüm işlem atomik olarak geri alınır (`SpendingLimitExceeded`).
- **Delegatecall Engeli:** `CALLTYPE_DELEGATECALL` girişimleri `DelegateCallBlockedByHook` hatasıyla engellenir.

---

## 3. TypeScript SDK Kurulumu (`sdk/spendingLimit.ts`)

```typescript
import { encodeSpendingLimitInitData, NATIVE_ETH_TOKEN } from "../sdk";

const hookInitData = encodeSpendingLimitInitData({
  whitelistEnabled: true,
  whitelistedTargets: [INK_USDC, SUPERCHAIN_TOKEN_BRIDGE, INK_PUBLIC_PAYMASTER],
  whitelistedRecipients: [AGENT_VAULT, INK_PUBLIC_PAYMASTER],
  tokenLimits: [
    {
      token: INK_USDC,
      limit: ethers.parseUnits("2500", 6), // Günlük 2.500 USDC
      periodDuration: 86_400,
    },
    {
      token: NATIVE_ETH_TOKEN,
      limit: ethers.parseEther("0.25"),    // Günlük 0.25 ETH
      periodDuration: 86_400,
    },
  ],
});
```
