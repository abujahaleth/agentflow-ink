# 01 — Modüler Hesap Mimarisi (ERC-4337 & ERC-7579)

`AgentFlowAccount`, otonom ajanların güvenli, yükseltilebilir ve gas-soyutlanmış biçimde çalışması için **ERC-4337** (Account Abstraction) ve **ERC-7579** (Minimal Modular Smart Accounts) standartlarını tek bir çekirdek kontratta birleştirir.

---

## 1. ERC-7579 Modül Tipleri

Kontrat, ERC-7579 standardının dört resmi modül tipinin tamamını destekler (`supportsModule(1..4) == true`):

| Tip ID | Sabit | Arayüz | AgentFlow Uygulaması | Sorumluluk |
| :---: | --- | --- | --- | --- |
| **1** | `MODULE_TYPE_VALIDATOR` | `IValidator` | `ECDSAValidator`, `SmartSessionsValidator` | `validateUserOp` ve ERC-1271 (`isValidSignatureWithSender`) imza & politika doğrulaması |
| **2** | `MODULE_TYPE_EXECUTOR` | `IExecutor` | `LiquidityGasExecutor` | `executeFromExecutor` üzerinden otonom likidite, köprüleme ve Paymaster onay işlemleri |
| **3** | `MODULE_TYPE_FALLBACK` | `IFallback` | `AgentCallbackFallback` | `bytes4` seçici tabanlı fallback yönlendirmesi + ERC-2771 `msg.sender` aktarımı |
| **4** | `MODULE_TYPE_HOOK` | `IHook` | `SpendingLimitHook` | Her yürütme öncesi (`preCheck`) ve sonrası (`postCheck`) zincir üstü harcama & whitelist denetimi |

---

## 2. EIP-7702 Uyumlu ERC-7201 İsim Alanı Depolaması

Bir EOA, **EIP-7702** ile kodunu `AgentFlowAccount` kontratına delege ettiğinde geleneksel sıralı depolama slotları (`slot 0, 1, 2...`) başka delegasyonlarla çakışma riski taşır.

`AgentFlowAccount`, tüm hesap durumunu **ERC-7201** isim alanı slotunda saklar:

```solidity
bytes32 private constant ACCOUNT_STORAGE_SLOT =
    0x7f1a4c6e3b928d0a51d2e3f81c930c7b40a6e19b37d5c28e0f1a8d74c6b2e900;
```

Bu tasarım sayesinde aynı `AgentFlowAccount` singleton kontratı hem:
1. **`AgentFlowAccountFactory`** (`CREATE2` deterministik proxy) ile karşı-olgusal akıllı hesaplar için, hem de
2. Doğrudan **EIP-7702** ile yükseltilmiş mevcut EOA'lar için güvenli biçimde kullanılır.

---

## 3. Validatör Yönlendirmesi (Nonce-Key Routing)

ERC-4337 `PackedUserOperation.nonce` alanı 256 bittir (`uint192 key | uint64 seq`). `AgentFlowAccount.validateUserOp` içinde aktif validatör şu kural ile seçilir:

```solidity
address validator = address(uint160(userOp.nonce >> 96));
if (validator == address(0)) {
    validator = s.defaultValidator;
}
```

- Üst 160 bit sıfırsa (`key == 0`), hesap `defaultValidator` (`ECDSAValidator`) kullanır.
- Üst 160 bit bir kurulu validatör adresini taşıyorsa (örneğin `SmartSessionsValidator`), doğrulama o modüle yönlendirilir.
- Kurulmamış bir validatör adresi gelirse `SIG_VALIDATION_FAILED (1)` döner.

SDK tarafında `buildValidatorNonceKey(validatorAddress, channelId)` bu 192-bitlik anahtarı otomatik üretir.

---

## 4. Yürütme Modları (`ModeCode`)

`ModeLib` ve `ExecutionLib` üzerinden desteklenen ERC-7579 yürütme modları:

| Mod | CallType (`byte 0`) | ExecType (`byte 1`) | Davranış |
| --- | :---: | :---: | --- |
| `SINGLE_DEFAULT` | `0x00` | `0x00` | Tek hedef çağrısı; hata durumunda tüm işlemi geri alır |
| `BATCH_DEFAULT` | `0x01` | `0x00` | Atomik çoklu çağrı (`Execution[]`); herhangi bir hata tüm paketi geri alır |
| `SINGLE_TRY` | `0x00` | `0x01` | Tek çağrı; hata durumunda `TryExecuteUnsuccessful` eventi yayar |
| `BATCH_TRY` | `0x01` | `0x01` | Çoklu çağrı; başarısız adımı izole eder ve kalan çağrıları yürütür |
| `DELEGATECALL_DEFAULT` | `0xFF` | `0x00` | Sadece ana sahip yetkisiyle; `SmartSessionsValidator` ve `SpendingLimitHook` tarafından engellenir |

---

## 5. İşlem Yaşam Döngüsü

```mermaid
sequenceDiagram
    participant Agent as Otonom Ajan
    participant EP as EntryPoint v0.8
    participant PM as Ink Paymaster
    participant Acc as AgentFlowAccount
    participant Val as Validator (ECDSA / SmartSessions)
    participant Hook as SpendingLimitHook
    participant Target as Hedef Kontrat / ERC-20

    Agent->>EP: handleOps([PackedUserOperation])
    EP->>Acc: validateUserOp(userOp, userOpHash, missingFunds)
    Acc->>Val: validateUserOp(userOp, userOpHash)
    Val-->>Acc: validationData (validUntil / validAfter)
    Acc-->>EP: validationData
    EP->>PM: validatePaymasterUserOp(userOp, userOpHash, maxCost)
    PM-->>EP: context, pmValidationData
    EP->>Acc: execute(mode, executionCalldata)
    Acc->>Hook: preCheck(msgSender, msgValue, msgData)
    Hook-->>Acc: hookData (bakiye anlık görüntüleri)
    Acc->>Target: call(target, value, data)
    Target-->>Acc: result
    Acc->>Hook: postCheck(hookData)
    Hook-->>Acc: OK (delta limit içinde)
    EP->>PM: postOp(mode, context, actualGasCost, gasPrice)
```

---

## 6. Güvenlik Değişmezleri

- **Tekil Başlatma:** `initializeAccount` ve `initializeWithModules` `s.initialized` bayrağı ile tekrar çağrılmaya karşı korumalıdır.
- **Global Hook Koruması:** Mevcut bir `globalHook` kuruluyken üzerine sessizce başka bir hook yazılamaz (`HookAlreadyInstalled`); önce sahip yetkisiyle `uninstallModule` gerekir.
- **Fallback Gönderici Doğruluğu:** Type 3 Fallback çağrılarında orijinal `msg.sender`, ERC-2771 standardına uygun olarak calldata sonuna 20 bayt olarak eklenir.
