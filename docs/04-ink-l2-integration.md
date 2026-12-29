# 04 — Ink L2 Entegrasyonu (Paymaster, EIP-7702 & SuperchainERC20)

AgentFlow, OP Stack tabanlı **Ink L2** ağının Mainnet (`57073`) ve Sepolia Testnet (`763373`) ortamları için yerel protokol adresleri ve SDK yardımcıları ile yapılandırılmıştır.

---

## 1. Doğrulanmış Ink L2 Ağ Parametreleri (`InkConstants.sol` & `sdk/config/inkNetworks.ts`)

| Parametre | Ink Mainnet | Ink Sepolia Testnet |
| --- | --- | --- |
| **Chain ID** | `57073` (`0xdef1`) | `763373` |
| **Birincil HTTPS RPC** | `https://rpc-gel.inkonchain.com` | `https://rpc-gel-sepolia.inkonchain.com` |
| **Yedek HTTPS RPC** | `https://rpc-qnd.inkonchain.com` | `https://rpc-qnd-sepolia.inkonchain.com` |
| **WebSocket RPC** | `wss://rpc-gel.inkonchain.com` | `wss://rpc-gel-sepolia.inkonchain.com` |
| **Block Explorer** | `https://explorer.inkonchain.com` | `https://explorer-sepolia.inkonchain.com` |
| **EntryPoint v0.7** | `0x0000000071727De22E5E9d8BAf0edAc6f37da032` | `0x0000000071727De22E5E9d8BAf0edAc6f37da032` |
| **EntryPoint v0.8** | `0x4337084D9E255Ff0702461CF8895CE9E3b5Ff108` | `0x4337084D9E255Ff0702461CF8895CE9E3b5Ff108` |
| **Ink Public Paymaster** | `0xFd1Ee688E0aC5905c28a0b99316E451beEc650d0` | `0xFd1Ee688E0aC5905c28a0b99316E451beEc650d0` |
| **Simple7702 Referans Delegate** | `0xe6Cae83BdE06E4c305530e199D7217f42808555B` | `0xe6Cae83BdE06E4c305530e199D7217f42808555B` |
| **OP Stack WETH Predeploy** | `0x4200000000000000000000000000000000000006` | `0x4200000000000000000000000000000000000006` |
| **L2ToL2CrossDomainMessenger** | `0x4200000000000000000000000000000000000023` | `0x4200000000000000000000000000000000000023` |
| **SuperchainTokenBridge** | `0x4200000000000000000000000000000000000028` | `0x4200000000000000000000000000000000000028` |
| **Bridged USDC.e (Mainnet)** | `0xF1815bd50389c46847f0Bda824eC8da914045D14` | Dinamik testnet token / `afUSD` |

---

## 2. Ink Paymaster Entegrasyonu (`InkPaymasterAdapter.sol`)

Otonom ajanlar ETH bakiyesi sıfır olsa dahi kesintisiz işlem yürütebilir. `InkPaymasterAdapter`, ERC-4337 v0.7/v0.8 `paymasterAndData[52:]` üzerinden iki mod sunar:

1. **`MODE_SPONSORED (0x00)` — Gasless Sponsorluk:**
   - Off-chain `sponsorSigner`, `(chainId, paymaster, entryPoint, userOp, validUntil, validAfter)` özetini imzalar.
   - Ajan 0 ETH ile ilk kurulum ve kritik dengeleme işlemlerini yürütür.
2. **`MODE_ERC20_GAS (0x01)` — Stablecoin ile Gas Ödemesi (USDC / USD₮0 / USDG):**
   - `LiquidityGasExecutor.approvePaymasterGasToken` ile ajan hesabı Paymaster'a stablecoin harcama onayı verir.
   - `validatePaymasterUserOp`, maksimum gas maliyetinin token karşılığını (`tokensPerEth` + `markupBps`) kontrol eder.
   - `postOp`, gerçekleşen gas maliyetini (`actualGasCost`) hesaplayıp stablecoin olarak `treasury` adresine tahsil eder.

---

## 3. EIP-7702 EOA Yükseltme Akışı (`EIP7702DelegationHelper.sol`)

Mevcut bir EOA, adresini değiştirmeden ve varlıklarını taşımadan doğrudan `AgentFlowAccount` yeteneklerine yükseltilebilir:

1. **Yetkilendirme Özeti (`MAGIC = 0x05`):**
   `computeAuthorizationDigest(chainId, agentFlowAccountImpl, nonce)` ile kanonik `keccak256(0x05 || rlp([chainId, impl, nonce]))` özeti üretilir ve EOA tarafından ham secp256k1 imzasıyla imzalanır.
2. **Delegasyon Göstergesi Doğrulaması:**
   EIP-7702 Type-4 işlemi onaylandığında EOA'nın zincir üstü kodu 23 baytlık `0xef0100 || AgentFlowAccountImpl` olur. `getDelegatedImplementation(eoa)` ve `isDelegatedToAgentFlow(eoa, impl)` bu durumu anlık doğrular.
3. **Atomik Modül Başlatma:**
   `buildFullBootstrapCalldata(...)` ile üretilen `initializeWithModules` çağrısı ilk işlemde tek seferde 4 modül tipini birden kurar (`ECDSAValidator` — boş `initData` ile EOA'yı kendi sahibi yapar — + `SmartSessionsValidator` + `LiquidityGasExecutor` + `AgentCallbackFallback` + `SpendingLimitHook`).

---

## 4. SuperchainERC20 (`ERC-7802`) Çapraz Zincir Likidite Yönetimi

`AgentFlowSuperchainERC20`, OP Stack Superchain birlikte çalışabilirlik standardını (`IERC7802`) uygular:

- `crosschainMint(address _to, uint256 _amount)` ve `crosschainBurn(address _from, uint256 _amount)` yalnızca kanonik **`SuperchainTokenBridge` (`0x4200000000000000000000000000000000000028`)** tarafından çağrılabilir (`onlySuperchainTokenBridge`).
- `supportsInterface(type(IERC7802).interfaceId)` (`0x33331994`) `true` döner.
- `LiquidityGasExecutor.bridgeSuperchainLiquidity(...)`, `executeFromExecutor` üzerinden `SuperchainTokenBridge.sendERC20(...)` çağırarak likidite havuzu veya wrapped token gerektirmeden Ink L2'den diğer Superchain ağlarına (OP Mainnet, Base, Unichain vb.) burn-and-mint transferi gerçekleştirir — ve `SpendingLimitHook.postCheck()` bu yakım miktarını dönem harcama limitine otomatik yansıtır.
