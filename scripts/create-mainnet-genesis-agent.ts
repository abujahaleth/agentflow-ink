import { ethers } from "hardhat";
import * as fs from "fs";
import * as path from "path";
import {
  ERC7579_MODULE_TYPES,
  buildTokenAgentSessionConfig,
  computePermissionId,
  encodeDeFiExecutorInitData,
  encodeSmartSessionsInitData,
  encodeSpendingLimitInitData,
} from "../sdk";

const INK_MAINNET_USDC_E = "0xF1815bd50389c46847f0Bda824eC8da914045D14";

async function main() {
  const manifestPath = path.join(__dirname, "..", "deployments", "inkMainnet-57073.json");
  const m = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const c = m.contracts;
  const [deployer] = await ethers.getSigners();
  const chainId = Number((await ethers.provider.getNetwork()).chainId);

  if (chainId !== 57073) {
    throw new Error(`Expected Ink Mainnet (57073), got ${chainId}`);
  }

  console.log("=========================================================================");
  console.log("  AGENTFLOW — INK MAINNET (57073) GENESIS AGENT ACCOUNT DEPLOYMENT");
  console.log("=========================================================================");
  console.log(`Deployer / Owner : ${deployer.address}`);
  console.log(`ETH Before       : ${ethers.formatEther(await ethers.provider.getBalance(deployer.address))} ETH\n`);

  const factory = await ethers.getContractAt("AgentFlowAccountFactory", c.AgentFlowAccountFactory);
  const smartSessions = await ethers.getContractAt("SmartSessionsValidator", c.SmartSessionsValidator);
  const fallbackMod = await ethers.getContractAt("AgentCallbackFallback", c.AgentCallbackFallback);
  const spendingHook = await ethers.getContractAt("SpendingLimitHook", c.SpendingLimitHook);

  const latestBlock = await ethers.provider.getBlock("latest");
  const now = latestBlock!.timestamp;

  const accountSalt = ethers.id("agentflow-ink-mainnet-genesis-agent-v1");
  const sessionSalt = ethers.id("genesis-session-v1");
  const sessionKeyAddress = deployer.address;

  const ecdsaInit = ethers.solidityPacked(["address"], [deployer.address]);
  const sessionCfg = buildTokenAgentSessionConfig({
    sessionKey: sessionKeyAddress,
    salt: sessionSalt,
    targetToken: INK_MAINNET_USDC_E,
    maxTotalUses: 100,
    maxTransferUses: 80,
    maxApproveUses: 20,
    validAfter: now,
    validUntil: now + 30 * 86_400, // 30-day hard expiry
  });

  const liqExecInit = ethers.AbiCoder.defaultAbiCoder().encode(
    ["tuple(address operator, address superchainBridge, address paymaster, uint256 maxSingleBridgeAmount)"],
    [
      {
        operator: deployer.address,
        superchainBridge: m.canonicalSuperchainBridge,
        paymaster: m.canonicalInkPaymaster,
        maxSingleBridgeAmount: ethers.parseUnits("10000", 6),
      },
    ]
  );

  const defiExecInit = encodeDeFiExecutorInitData({
    operator: deployer.address,
    paused: false,
  });

  const profileSelector = fallbackMod.interface.getFunction("getAgentProfile")!.selector;
  const fallbackInit = ethers.AbiCoder.defaultAbiCoder().encode(
    ["bytes4", "bytes1", "bytes"],
    [
      profileSelector,
      "0xfe", // CALLTYPE_STATIC
      ethers.AbiCoder.defaultAbiCoder().encode(["string"], ["https://agentflow-ink.vercel.app/.well-known/ai-catalog.json"]),
    ]
  );

  const hookInit = encodeSpendingLimitInitData({
    whitelistEnabled: true,
    whitelistedTargets: [INK_MAINNET_USDC_E, m.canonicalSuperchainBridge],
    whitelistedRecipients: [
      c.AgentFlowRevenueVault,
      c.LiquidityGasExecutor,
      m.canonicalInkPaymaster,
      m.feeTiers.revenueSplits[0].recipient,
    ],
    tokenLimits: [
      {
        token: INK_MAINNET_USDC_E,
        limit: ethers.parseUnits("10000", 6), // 10,000 USDC.e / 24h cap
        periodDuration: 86_400,
      },
    ],
  });

  const genesisAccountAddr = await factory["getAddress(bytes32,address,bytes)"](
    accountSalt,
    c.ECDSAValidator,
    ecdsaInit
  );

  console.log(`Predicted Genesis Agent Account: ${genesisAccountAddr}`);
  const tx = await factory.createAccount(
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
        initData: liqExecInit,
      },
      {
        moduleTypeId: ERC7579_MODULE_TYPES.EXECUTOR,
        module: c.AgentDeFiExecutor,
        initData: defiExecInit,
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
    { gasLimit: 2_200_000 }
  );

  const rec = await tx.wait(2);
  if (!rec || rec.status !== 1) throw new Error(`CreateAccount reverted: ${tx.hash}`);

  // Verify live on-chain state
  const account = await ethers.getContractAt("AgentFlowAccount", genesisAccountAddr);
  const [m1, m2, m3, m4, m5, remLim, sessionState] = await Promise.all([
    account.isModuleInstalled(1, c.ECDSAValidator, "0x"),
    account.isModuleInstalled(1, c.SmartSessionsValidator, "0x"),
    account.isModuleInstalled(2, c.LiquidityGasExecutor, "0x"),
    account.isModuleInstalled(2, c.AgentDeFiExecutor, "0x"),
    account.isModuleInstalled(4, c.SpendingLimitHook, "0x"),
    spendingHook.getRemainingAllowance(genesisAccountAddr, INK_MAINNET_USDC_E),
    smartSessions.getSession(
      genesisAccountAddr,
      computePermissionId(chainId, c.SmartSessionsValidator, genesisAccountAddr, sessionKeyAddress, sessionSalt)
    ),
  ]);

  const accountAsFallback = await ethers.getContractAt("AgentCallbackFallback", genesisAccountAddr);
  const [profileUri] = await accountAsFallback.getAgentProfile();

  // Record genesisAgentAccount in deployments/inkMainnet-57073.json
  m.genesisAgentAccount = {
    address: genesisAccountAddr,
    txHash: tx.hash,
    blockNumber: rec.blockNumber,
    explorerUrl: `https://explorer.inkonchain.com/address/${genesisAccountAddr}`,
    txUrl: `https://explorer.inkonchain.com/tx/${tx.hash}`,
  };
  fs.writeFileSync(manifestPath, JSON.stringify(m, null, 2));

  console.log(`\n[SUCCESS] Ink Mainnet Genesis Agent Account LIVE!`);
  console.log(`  Address          : ${genesisAccountAddr}`);
  console.log(`  Tx Hash          : https://explorer.inkonchain.com/tx/${tx.hash}`);
  console.log(`  Modules (5/5)    : ECDSA=${m1}, SmartSessions=${m2}, LiqExec=${m3}, DeFiExec=${m4}, Hook=${m5}`);
  console.log(`  Daily USDC.e Cap : ${ethers.formatUnits(remLim, 6)} USDC.e (Whitelist=ON)`);
  console.log(`  SmartSession     : active=${sessionState.active}, maxUses=${sessionState.maxTotalUses}`);
  console.log(`  Fallback Profile : ${profileUri}`);
  console.log(`  ETH Remaining    : ${ethers.formatEther(await ethers.provider.getBalance(deployer.address))} ETH`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
