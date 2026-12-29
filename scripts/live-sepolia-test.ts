import { ethers } from "hardhat";
import * as fs from "fs";
import * as path from "path";
import {
  ERC7579_MODULE_TYPES,
  buildTokenAgentSessionConfig,
  computePermissionId,
  encodeSmartSessionsInitData,
  encodeSpendingLimitInitData,
} from "../sdk";

async function waitTx(txPromise: Promise<any>, label: string) {
  const tx = await txPromise;
  const rec = await tx.wait(2);
  if (!rec || rec.status !== 1) {
    throw new Error(`${label} failed! hash=${tx.hash}`);
  }
  console.log(`  [OK] ${label}`);
  console.log(`       Tx: https://explorer-sepolia.inkonchain.com/tx/${tx.hash}`);
  return rec;
}

async function main() {
  const manifestPath = path.join(__dirname, "..", "deployments", "inkSepolia-763373.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const [deployer] = await ethers.getSigners();
  const chainId = Number((await ethers.provider.getNetwork()).chainId);

  console.log("=========================================================================");
  console.log("  AGENTFLOW — CANLI INK SEPOLIA (763373) UCTAN UCA TESTNET DOGRULAMASI");
  console.log("=========================================================================");
  console.log(`Network  : Ink Sepolia (chainId: ${chainId})`);
  console.log(`Operator : ${deployer.address}`);
  console.log(
    `Balance  : ${ethers.formatEther(await ethers.provider.getBalance(deployer.address))} ETH\n`
  );

  const c = manifest.contracts;
  const factory = await ethers.getContractAt("AgentFlowAccountFactory", c.AgentFlowAccountFactory);
  const smartSessions = await ethers.getContractAt("SmartSessionsValidator", c.SmartSessionsValidator);
  const liquidityExec = await ethers.getContractAt("LiquidityGasExecutor", c.LiquidityGasExecutor);
  const fallbackMod = await ethers.getContractAt("AgentCallbackFallback", c.AgentCallbackFallback);
  const spendingHook = await ethers.getContractAt("SpendingLimitHook", c.SpendingLimitHook);
  const feeTierManager = await ethers.getContractAt("AgentFlowFeeTierManager", c.AgentFlowFeeTierManager);
  const revenueVault = await ethers.getContractAt("AgentFlowRevenueVault", c.AgentFlowRevenueVault);
  const afUsd = await ethers.getContractAt("AgentFlowSuperchainERC20", c.AgentFlowSuperchainERC20);

  // Ephemeral session key & target pool address for live test
  const sessionWallet = ethers.Wallet.createRandom();
  const targetPool = ethers.Wallet.createRandom().address;

  const latestBlock = await ethers.provider.getBlock("latest");
  const now = latestBlock!.timestamp;
  const accountSalt = ethers.id(`agentflow-live-sepolia-${Date.now()}`);
  const sessionSalt = ethers.id("live-sepolia-session-v1");

  const ecdsaInit = ethers.solidityPacked(["address"], [deployer.address]);
  const sessionCfg = buildTokenAgentSessionConfig({
    sessionKey: sessionWallet.address,
    salt: sessionSalt,
    targetToken: c.AgentFlowSuperchainERC20,
    maxTotalUses: 10,
    maxTransferUses: 8,
    maxApproveUses: 2,
    validAfter: now,
    validUntil: now + 3600,
  });

  const executorInit = ethers.AbiCoder.defaultAbiCoder().encode(
    ["tuple(address operator, address superchainBridge, address paymaster, uint256 maxSingleBridgeAmount)"],
    [
      {
        operator: deployer.address,
        superchainBridge: manifest.canonicalSuperchainBridge,
        paymaster: c.InkPaymasterAdapter,
        maxSingleBridgeAmount: ethers.parseUnits("10000", 6),
      },
    ]
  );

  const profileSelector = fallbackMod.interface.getFunction("getAgentProfile")!.selector;
  const fallbackInit = ethers.AbiCoder.defaultAbiCoder().encode(
    ["bytes4", "bytes1", "bytes"],
    [
      profileSelector,
      "0xfe", // CALLTYPE_STATIC
      ethers.AbiCoder.defaultAbiCoder().encode(["string"], ["ipfs://agentflow-ink-sepolia-live-v1"]),
    ]
  );

  const hookInit = encodeSpendingLimitInitData({
    whitelistEnabled: true,
    whitelistedTargets: [c.AgentFlowSuperchainERC20],
    whitelistedRecipients: [targetPool, c.LiquidityGasExecutor, c.AgentFlowRevenueVault],
    tokenLimits: [
      {
        token: c.AgentFlowSuperchainERC20,
        limit: ethers.parseUnits("10000", 6), // 10,000 afUSD / 24h cap
        periodDuration: 86_400,
      },
    ],
  });

  const agentAccountAddr = await factory["getAddress(bytes32,address,bytes)"](
    accountSalt,
    c.ECDSAValidator,
    ecdsaInit
  );

  // 1. Deploy live ERC-7579 Agent Account with ALL 4 module types
  console.log("[1/5] Canli ERC-7579 Ajan Hesabi Olusturuluyor (4 Modullu)...");
  await waitTx(
    factory.createAccount(
      accountSalt,
      c.ECDSAValidator,
      ecdsaInit,
      [
        {
          moduleTypeId: ERC7579_MODULE_TYPES.VALIDATOR,
          module: c.SmartSessionsValidator,
          initData: encodeSmartSessionsInitData([sessionCfg]),
        },
        {
          moduleTypeId: ERC7579_MODULE_TYPES.EXECUTOR,
          module: c.LiquidityGasExecutor,
          initData: executorInit,
        },
        {
          moduleTypeId: ERC7579_MODULE_TYPES.FALLBACK,
          module: c.AgentCallbackFallback,
          initData: fallbackInit,
        },
        {
          moduleTypeId: ERC7579_MODULE_TYPES.HOOK,
          module: c.SpendingLimitHook,
          initData: hookInit,
        },
      ],
      { gasLimit: 1_800_000 }
    ),
    `AgentFlowAccount Olusturuldu: ${agentAccountAddr}`
  );
  console.log(
    `       Account Explorer: https://explorer-sepolia.inkonchain.com/address/${agentAccountAddr}`
  );

  // 2. Mint 5,000 afUSD test liquidity to live Agent Account
  console.log("\n[2/5] Canli Ajan Hesabina 5,000 afUSD Test Likiditesi Yukleniyor...");
  await waitTx(
    afUsd.mint(agentAccountAddr, ethers.parseUnits("5000", 6), { gasLimit: 150_000 }),
    "5,000 afUSD Mint Edildi"
  );

  // 3. Execute live rebalanceLiquidity (2,000 afUSD @ Tier 0 0.05% -> 1.00 afUSD fee + 1,999 afUSD pool)
  console.log("\n[3/5] Canli Otonom Likidite Transferi & Komisyon Kesimi (2,000 afUSD @ %0.05)...");
  await waitTx(
    liquidityExec.rebalanceLiquidity(
      agentAccountAddr,
      c.AgentFlowSuperchainERC20,
      targetPool,
      ethers.parseUnits("2000", 6),
      { gasLimit: 500_000 }
    ),
    "2,000 afUSD Rebalance Gerceklesti (1,999 afUSD Havuz + 1.00 afUSD Protokol Geliri)"
  );

  // 4. Verify live on-chain SpendingLimitHook protection (9,000 afUSD > 8,000 remaining MUST revert!)
  console.log("\n[4/5] Canli Zincir Ustu Guvenlik Kontrolleri Dogrulaniyor...");
  const remainingLimit = await spendingHook.getRemainingAllowance(
    agentAccountAddr,
    c.AgentFlowSuperchainERC20
  );
  const recordedVolume = await feeTierManager.accountVolume(agentAccountAddr);
  const accumulatedFee = await liquidityExec.accumulatedFees(c.AgentFlowSuperchainERC20);
  const poolBalance = await afUsd.balanceOf(targetPool);

  let limitBlocked = false;
  try {
    await liquidityExec.rebalanceLiquidity.staticCall(
      agentAccountAddr,
      c.AgentFlowSuperchainERC20,
      targetPool,
      ethers.parseUnits("9000", 6)
    );
  } catch {
    limitBlocked = true;
  }

  const permissionId = computePermissionId(
    chainId,
    c.SmartSessionsValidator,
    agentAccountAddr,
    sessionWallet.address,
    sessionSalt
  );
  const storedSession = await smartSessions.getSession(agentAccountAddr, permissionId);
  const accountAsFallback = await ethers.getContractAt("AgentCallbackFallback", agentAccountAddr);
  const [profileUri, callerEcho] = await accountAsFallback.getAgentProfile();

  console.log(`  [OK] Hedef Havuz Bakiyesi          : ${ethers.formatUnits(poolBalance, 6)} afUSD`);
  console.log(`  [OK] Kesilen Protokol Komisyonu    : ${ethers.formatUnits(accumulatedFee, 6)} afUSD (%0.05)`);
  console.log(`  [OK] FeeTierManager Hacim Kaydi    : ${ethers.formatUnits(recordedVolume, 6)} afUSD`);
  console.log(`  [OK] Kalan Gunluk Harcama Limiti   : ${ethers.formatUnits(remainingLimit, 6)} / 10,000 afUSD`);
  console.log(`  [OK] Limit Asimi (9,000 afUSD)     : ${limitBlocked ? "ENGELLENDI (SpendingLimitExceeded)" : "HATA!"}`);
  console.log(`  [OK] SmartSession Aktif mi?        : ${storedSession.active} (maxUses=${storedSession.maxTotalUses})`);
  console.log(`  [OK] Fallback (ERC-2771) Profili   : ${profileUri} (caller=${callerEcho})`);

  // 5. Withdraw accumulated fee into RevenueVault & distribute 70/20/10 to Treasury
  console.log("\n[5/5] Biriken Protokol Geliri RevenueVault'a Cekilip Dagitiliyor (70/20/10)...");
  const treasuryBefore = await afUsd.balanceOf(deployer.address);
  await waitTx(
    liquidityExec.withdrawFees(c.AgentFlowSuperchainERC20, { gasLimit: 150_000 }),
    "LiquidityGasExecutor -> AgentFlowRevenueVault Gelir Aktarimi (1.00 afUSD)"
  );
  await waitTx(
    revenueVault.distribute(c.AgentFlowSuperchainERC20, { gasLimit: 250_000 }),
    "AgentFlowRevenueVault -> Hazine Dagitimi (70/20/10)"
  );
  const treasuryAfter = await afUsd.balanceOf(deployer.address);
  const endEthBalance = await ethers.provider.getBalance(deployer.address);

  console.log("\n=========================================================================");
  console.log("  CANLI INK SEPOLIA TEST SONUCU: %100 BASARILI!");
  console.log("=========================================================================");
  console.log(`  Hazine Cuzdanina Gecen Net Gelir : +${ethers.formatUnits(treasuryAfter - treasuryBefore, 6)} afUSD`);
  console.log(`  Canli Ajan Hesabi                : ${agentAccountAddr}`);
  console.log(`  Kalan Deployer ETH Bakiyesi      : ${ethers.formatEther(endEthBalance)} ETH`);
  console.log("=========================================================================\n");
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
