# 02 — SmartSessions Oturum Anahtarı Spesifikasyonu

`SmartSessionsValidator` (`contracts/modules/validators/SmartSessionsValidator.sol`), otonom ajanlara ana hesap anahtarını (master key) vermeden **dar kapsamlı, süreli ve adet sınırlı** yetki (Session Key) tanımlayan bir **ERC-7579 Type 1 Validatör** modülüdür.

---

## 1. Politika Bileşenleri

Her SmartSession oturumu, benzersiz bir `permissionId` ile indekslenir:

```solidity
permissionId = keccak256(abi.encode(block.chainid, address(validator), account, sessionKey, salt));
```

Bir oturum şu dört zorunlu kontrolü uygular:

1. **Hedef Kontrat Kısıtlaması (`ActionRule.target`):** Oturum anahtarı yalnızca izin listesinde açıkça tanımlanan hedef kontrat adreslerini çağırabilir.
2. **Fonksiyon Seçici Kısıtlaması (`ActionRule.selector`):**
   - `transfer(address,uint256)` → **`0xa9059cbb`**
   - `approve(address,uint256)` → **`0x095ea7b3`**
   - İsteğe bağlı diğer hedef/seçici çiftleri (`SessionConfig.actions`) üzerinden eklenebilir; tanımlanmamış hiçbir seçici (ör. `transferFrom` `0x23b872dd`) geçemez.
3. **Çift Katmanlı Kullanım Limiti (`Usage Limits`):**
   - **Oturum Toplam Limiti:** `maxTotalUses` (> 0 zorunlu) & `usedCount`
   - **Aksiyon Bazlı Limit:** Her `(target, selector)` çifti için ayrı `maxUses` & `usedCount` (örneğin `approve` en fazla 1 kez, `transfer` en fazla 10 kez).
4. **Hard Expiry (`validUntil` & `validAfter`):**
   - `validUntil == 0` veya `validUntil <= validAfter` olan oturumlar reddedilir (`InvalidExpiryRange`).
   - Süre aşımı **iki yerde birden** denetlenir:
     1. Zincir üstünde `block.timestamp > session.validUntil` kontrolü doğrudan `SIG_VALIDATION_FAILED` döndürür.
     2. ERC-4337 `validationData` içine `packValidationData(false, validUntil, validAfter)` ile paketlenir; böylece bundler ve EntryPoint süresi dolmuş `UserOperation`'ı mempool aşamasında reddeder.

---

## 2. İmza ve `UserOperation` Paketleme Formatı

SmartSessions validatörünü hedefleyen bir `PackedUserOperation`:

- **`nonce`:** `buildValidatorNonceKey(smartSessionsAddress, channelId)` ile üretilen anahtar (üst 160 bit = `SmartSessionsValidator` adresi).
- **`signature` (tam 97 bayt):**
  ```text
  [0..31]  : bytes32 permissionId
  [32..96] : bytes65 sessionKey ECDSA imzası (r || s || v)
  ```
- **`callData`:** Yalnızca `IERC7579Account.execute(ModeCode, bytes)` seçicisi kabul edilir.

---

## 3. Yetki Yükseltmeye Karşı Korumalar

| Saldırı Vektörü | Alınan Önlem |
| --- | --- |
| Oturum anahtarının `installModule` / `uninstallModule` çağırması | `outerSelector != IERC7579Account.execute.selector` kontrolü ile anında reddedilir |
| Oturum anahtarının `CALLTYPE_DELEGATECALL` ile depolamayı değiştirmesi | Yalnızca `CALLTYPE_SINGLE` ve `CALLTYPE_BATCH` izin verilir; `DELEGATECALL` reddedilir |
| Oturum anahtarının `AgentFlowAccount` veya `SmartSessionsValidator` adresini hedeflemesi | `target == account || target == address(this)` kontrolü ile engellenir |
| Ele geçirilmiş oturum anahtarının durdurulması | Ana sahip `revokeSession(permissionId)` ile oturumu tek blokta kalıcı olarak iptal eder |

---

## 4. Solidity & TypeScript SDK Kullanımı

### Solidity Yardımcı Fonksiyonu

```solidity
bytes32 permissionId = smartSessions.enableTokenAgentSession(
    agentSessionKey,
    keccak256("ink-liquidity-session-1"),
    usdcAddress,
    20,          // maxTotalUses
    18,          // maxTransferUses (0xa9059cbb)
    2,           // maxApproveUses  (0x095ea7b3)
    uint48(block.timestamp),
    uint48(block.timestamp + 1 hours) // hard expiry
);
```

### TypeScript SDK (`sdk/smartSessions.ts`)

```typescript
import {
  buildTokenAgentSessionConfig,
  buildValidatorNonceKey,
  computePermissionId,
  encodeSmartSessionsInitData,
  signSmartSessionUserOp,
} from "../sdk";

const cfg = buildTokenAgentSessionConfig({
  sessionKey: agentWallet.address,
  salt: ethers.id("ink-agent-session-01"),
  targetToken: INK_USDC,
  maxTotalUses: 20,
  maxTransferUses: 18,
  maxApproveUses: 2,
  validAfter: now,
  validUntil: now + 3600,
});

const initData = encodeSmartSessionsInitData([cfg]);
const nonceKey = buildValidatorNonceKey(SMART_SESSIONS_ADDRESS, 0);
const signature = await signSmartSessionUserOp(agentWallet, permissionId, userOpHash);
```
