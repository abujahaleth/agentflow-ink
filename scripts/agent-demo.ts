import { ethers } from "hardhat";
import { Contract } from "ethers";
import {
  ERC7579_MODES,
  ERC7579_MODULE_TYPES,
  buildTokenAgentSessionConfig,
  buildValidatorNonceKey,
  computePermissionId,
  encodeDeFiExecutorInitData,
  encodeERC20PaymasterData,
  encodeSingleExecution,
  encodeSmartSessionsInitData,
  encodeSpendingLimitInitData,
  packUint128Pair,
  signSmartSessionUserOp,
} from "../sdk";

/**
 * AgentFlow Live Autonomous Bot Volume & Low-Margin Revenue Demo
 * Demonstrates bot-magnet tiered pricing ("sürümden kazanma"):
 *   - Tier 0 ($0+):      0.08% swap | 0.05% vault & bridge
 *   - Tier 1 ($50,000+): 0.05% swap | 0.03% vault & bridge (automatically unlocked mid-demo!)
 */
async function main() {
  const [
    protocolOwner,
    accountOwner,
    agentOperator,
    sessionKey,
    sponsorSigner,
    treasuryWallet,
    gasReserveWallet,
    opsWallet,
    externalRecipient,
  ] = await ethers.getSigners();
  const chainId = Number((await ethers.provider.getNetwork()).chainId);

  console.log("\n========================================================================");
  console.log("  AGENTFLOW — SURUMDEN KAZANMA (KADEMELI DUSUK KOMISYON) AJAN DEMOSU");
  console.log("========================================================================\n");

  const entryPoint = await (await ethers.getContractFactory("MockEntryPoint")).deploy();
  const accountImpl = await (await ethers.getContractFactory("AgentFlowAccount")).deploy(
    await entryPoint.getAddress()
  );
  const factory = await (await ethers.getContractFactory("AgentFlowAccountFactory")).deploy(
    await accountImpl.getAddress()
  );
  const revenueVault = await (await ethers.getContractFactory("AgentFlowRevenueVault")).deploy([
    { recipient: treasuryWallet.address, shareBps: 7000 },
    { recipient: gasReserveWallet.address, shareBps: 2000 },
    { recipient: opsWallet.address, shareBps: 1000 },
  ]);
  const vaultAddr = await revenueVault.getAddress();

  const feeTierManager = await (await ethers.getContractFactory("AgentFlowFeeTierManager")).deploy();
  const tierAddr = await feeTierManager.getAddress();

  const ecdsaValidator = await (await ethers.getContractFactory("ECDSAValidator")).deploy();
  const smartSessions = await (await ethers.getContractFactory("SmartSessionsValidator")).deploy();
  const defiExecutor = await (await ethers.getContractFactory("AgentDeFiExecutor")).deploy(
    vaultAddr,
    8, // 0.08% base swap
    5  // 0.05% base vault
  );
  const liquidityExecutor = await (await ethers.getContractFactory("LiquidityGasExecutor")).deploy(
    vaultAddr,
    5  // 0.05% base rebalance & bridge
  );
  await defiExecutor.setFeeTierManager(tierAddr);
  await liquidityExecutor.setFeeTierManager(tierAddr);
  await feeTierManager.setAuthorizedRecorder(await defiExecutor.getAddress(), true);
  await feeTierManager.setAuthorizedRecorder(await liquidityExecutor.getAddress(), true);

  const spendingHook = await (await ethers.getContractFactory("SpendingLimitHook")).deploy();
  const paymaster = await (await ethers.getContractFactory("InkPaymasterAdapter")).deploy(
    await entryPoint.getAddress(),
    sponsorSigner.address,
    vaultAddr,
    5  // 0.05% Paymaster protocol fee
  );
  await paymaster.deposit({ value: ethers.parseEther("5") });
  await paymaster.setMaxSponsoredGasWei(ethers.parseEther("0.005"));

  await revenueVault.setAuthorizedSource(await defiExecutor.getAddress(), true);
  await revenueVault.setAuthorizedSource(await liquidityExecutor.getAddress(), true);
  await revenueVault.setAuthorizedSource(await paymaster.getAddress(), true);

  const bridge = await (await ethers.getContractFactory("MockSuperchainTokenBridge")).deploy();
  const usdc = await (await ethers.getContractFactory("AgentFlowSuperchainERC20")).deploy(
    "Ink USDC",
    "USDC",
    6,
    await bridge.getAddress()
  );
  const weth = await (await ethers.getContractFactory("AgentFlowSuperchainERC20")).deploy(
    "Ink WETH",
    "WETH",
    18,
    await bridge.getAddress()
  );
  const dexRouter = await (await ethers.getContractFactory("MockDEXRouter")).deploy();
  await dexRouter.setRate(await usdc.getAddress(), await weth.getAddress(), ethers.parseUnits("3.333333", 26));
  await weth.mint(await dexRouter.getAddress(), ethers.parseEther("500"));

  const yieldVault = await (await ethers.getContractFactory("MockYieldVault")).deploy(
    await usdc.getAddress()
  );
  await paymaster.configureGasToken(await usdc.getAddress(), true, ethers.parseUnits("3000", 6), 500);

  const latestBlock = await ethers.provider.getBlock("latest");
  const now = latestBlock!.timestamp;
  const sessionSalt = ethers.id("demo-session-lowfee");
  const sessionCfg = buildTokenAgentSessionConfig({
    sessionKey: sessionKey.address,
    salt: sessionSalt,
    targetToken: await usdc.getAddress(),
    maxTotalUses: 10,
    maxTransferUses: 8,
    maxApproveUses: 2,
    validAfter: now,
    validUntil: now + 3600,
  });

  const salt = ethers.id("high-freq-bot-01");
  const ecdsaInit = ethers.solidityPacked(["address"], [accountOwner.address]);
  const agentAccountAddr = await factory["getAddress(bytes32,address,bytes)"](
    salt,
    await ecdsaValidator.getAddress(),
    ecdsaInit
  );

  await factory.createAccount(salt, await ecdsaValidator.getAddress(), ecdsaInit, [
    {
      moduleTypeId: ERC7579_MODULE_TYPES.VALIDATOR,
      module: await smartSessions.getAddress(),
      initData: encodeSmartSessionsInitData([sessionCfg]),
    },
    {
      moduleTypeId: ERC7579_MODULE_TYPES.EXECUTOR,
      module: await defiExecutor.getAddress(),
      initData: encodeDeFiExecutorInitData({ operator: agentOperator.address, paused: false }),
    },
    {
      moduleTypeId: ERC7579_MODULE_TYPES.EXECUTOR,
      module: await liquidityExecutor.getAddress(),
      initData: ethers.AbiCoder.defaultAbiCoder().encode(
        ["tuple(address operator, address superchainBridge, address paymaster, uint256 maxSingleBridgeAmount)"],
        [
          {
            operator: agentOperator.address,
            superchainBridge: await bridge.getAddress(),
            paymaster: await paymaster.getAddress(),
            maxSingleBridgeAmount: ethers.parseUnits("50000", 6),
          },
        ]
      ),
    },
    {
      moduleTypeId: ERC7579_MODULE_TYPES.HOOK,
      module: await spendingHook.getAddress(),
      initData: encodeSpendingLimitInitData({
        whitelistEnabled: true,
        whitelistedTargets: [
          await usdc.getAddress(),
          await dexRouter.getAddress(),
          await yieldVault.getAddress(),
          await bridge.getAddress(),
        ],
        whitelistedRecipients: [
          vaultAddr,
          await dexRouter.getAddress(),
          await yieldVault.getAddress(),
          await liquidityExecutor.getAddress(),
          await paymaster.getAddress(),
          externalRecipient.address,
        ],
        tokenLimits: [
          {
            token: await usdc.getAddress(),
            limit: ethers.parseUnits("100000", 6), // $100k/day pro-bot safety cap
            periodDuration: 86_400,
          },
        ],
      }),
    },
  ]);

  const account = await ethers.getContractAt("AgentFlowAccount", agentAccountAddr);
  await usdc.mint(agentAccountAddr, ethers.parseUnits("120000", 6));

  console.log(`[1] Pro Bot Hesabi Acildi: ${agentAccountAddr}`);
  console.log(`    ETH: 0 ETH | Sermaye: 120,000 USDC | Kademe: Tier 0 (Standard Bot)\n`);

  // Step A: Tier 0 Swap — 30,000 USDC @ 0.08% = 24.00 USDC
  await (defiExecutor.connect(agentOperator) as Contract).executeSwap(
    agentAccountAddr,
    await dexRouter.getAddress(),
    [await usdc.getAddress(), await weth.getAddress()],
    ethers.parseUnits("30000", 6),
    1n,
    now + 600
  );
  console.log(`[2] Swap #1 (Tier 0 - %0.08)   : 30,000 USDC -> WETH | Gelir: +24.00 USDC`);

  // Step B: Tier 0 Yield Deposit — 25,000 USDC @ 0.05% = 12.50 USDC (cumulative volume = $55k -> UNLOCKS TIER 1!)
  await (defiExecutor.connect(agentOperator) as Contract).depositToYieldVault(
    agentAccountAddr,
    await yieldVault.getAddress(),
    await usdc.getAddress(),
    ethers.parseUnits("25000", 6)
  );
  const [newTierIdx] = await feeTierManager.getAccountTier(agentAccountAddr);
  console.log(
    `[3] Yield Yatirimi (Tier 0-%0.05): 25,000 USDC       | Gelir: +12.50 USDC  ==> OTOMATIK TERFI: Tier ${newTierIdx} (Pro Bot!)`
  );

  // Step C: Tier 1 Discounted Swap — 20,000 USDC @ 0.05% (down from 0.08%!) = 10.00 USDC
  await (defiExecutor.connect(agentOperator) as Contract).executeSwap(
    agentAccountAddr,
    await dexRouter.getAddress(),
    [await usdc.getAddress(), await weth.getAddress()],
    ethers.parseUnits("20000", 6),
    1n,
    now + 600
  );
  console.log(`[4] Swap #2 (Tier 1 - %0.05)   : 20,000 USDC -> WETH | Gelir: +10.00 USDC (Otomatik Pro indirimi!)`);

  // Step D: Tier 1 Discounted Superchain Bridge — 10,000 USDC @ 0.03% = 3.00 USDC
  await (liquidityExecutor.connect(agentOperator) as Contract).bridgeSuperchainLiquidity(
    agentAccountAddr,
    await usdc.getAddress(),
    externalRecipient.address,
    ethers.parseUnits("10000", 6),
    57073
  );
  await (liquidityExecutor.connect(protocolOwner) as Contract).withdrawFees(await usdc.getAddress());
  console.log(`[5] Superchain Kopru (Tier 1-%0.03): 10,000 USDC     | Gelir:  +3.00 USDC`);

  // Step E: 0 ETH SmartSession Transfer via Paymaster (0.05% protocol fee)
  await (liquidityExecutor.connect(agentOperator) as Contract).approvePaymasterGasToken(
    agentAccountAddr,
    await usdc.getAddress(),
    ethers.parseUnits("50", 6)
  );
  const permissionId = computePermissionId(
    chainId,
    await smartSessions.getAddress(),
    agentAccountAddr,
    sessionKey.address,
    sessionSalt
  );
  const sessionNonceKey = buildValidatorNonceKey(await smartSessions.getAddress(), 0);
  const sessionOp = {
    sender: agentAccountAddr,
    nonce: await entryPoint.getNonce(agentAccountAddr, sessionNonceKey),
    initCode: "0x",
    callData: account.interface.encodeFunctionData("execute", [
      ERC7579_MODES.SINGLE_DEFAULT,
      encodeSingleExecution(
        await usdc.getAddress(),
        0n,
        usdc.interface.encodeFunctionData("transfer", [
          externalRecipient.address,
          ethers.parseUnits("1000", 6),
        ])
      ),
    ]),
    accountGasLimits: packUint128Pair(450_000n, 450_000n),
    preVerificationGas: 50_000n,
    gasFees: packUint128Pair(1_000_000_000n, 2_000_000_000n),
    paymasterAndData: encodeERC20PaymasterData(
      await paymaster.getAddress(),
      150_000n,
      150_000n,
      await usdc.getAddress()
    ),
    signature: "0x",
  };
  sessionOp.signature = await signSmartSessionUserOp(
    sessionKey,
    permissionId,
    await entryPoint.getUserOpHash(sessionOp)
  );
  await entryPoint.handleOps([sessionOp], protocolOwner.address);
  await (paymaster.connect(protocolOwner) as Contract).withdrawFees(await usdc.getAddress());

  const totalVolume = await feeTierManager.accountVolume(agentAccountAddr);
  const totalRevenue = await revenueVault.pendingBalance(await usdc.getAddress());
  await (revenueVault.connect(protocolOwner) as Contract).distribute(await usdc.getAddress());

  console.log("\n------------------------------------------------------------------------");
  console.log("  AGENTFLOW SURUMDEN KAZANMA — OZET RAPOR");
  console.log("------------------------------------------------------------------------");
  console.log(`  Bot Toplam Islem Hacmi          : ${ethers.formatUnits(totalVolume, 6)} USDC`);
  console.log(`  Toplam Net Protokol Geliri      : ${ethers.formatUnits(totalRevenue, 6)} USDC`);
  console.log(`  -> %70 Ana Hazine (Treasury)    : ${ethers.formatUnits(await usdc.balanceOf(treasuryWallet.address), 6)} USDC`);
  console.log(`  -> %20 Gas Sponsor Rezervi      : ${ethers.formatUnits(await usdc.balanceOf(gasReserveWallet.address), 6)} USDC`);
  console.log(`  -> %10 Operasyon / Gelistirme   : ${ethers.formatUnits(await usdc.balanceOf(opsWallet.address), 6)} USDC`);
  console.log("========================================================================\n");
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
