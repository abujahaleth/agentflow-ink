import { ethers, network } from "hardhat";
import * as fs from "fs";
import * as path from "path";
import { INK_MAINNET, INK_SEPOLIA, INK_PREDEPLOYS } from "../sdk/config/inkNetworks";

async function waitForCode(address: string, isLocal: boolean) {
  if (isLocal) return;
  for (let i = 0; i < 15; i++) {
    const code = await ethers.provider.getCode(address);
    if (code && code.length > 2) {
      await new Promise((r) => setTimeout(r, 1500));
      return;
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
}

async function deployContract(name: string, args: unknown[], isLocal: boolean) {
  const Factory = await ethers.getContractFactory(name);
  const contract = await Factory.deploy(...args);
  const deployTx = contract.deploymentTransaction();
  if (deployTx && !isLocal) {
    await deployTx.wait(2);
  } else {
    await contract.waitForDeployment();
  }
  const addr = await contract.getAddress();
  await waitForCode(addr, isLocal);
  console.log(`  [+] ${name.padEnd(28)} : ${addr}`);
  return contract;
}

async function main() {
  const [deployer] = await ethers.getSigners();
  const chainId = Number((await ethers.provider.getNetwork()).chainId);
  const isLocal = chainId === 31337;

  console.log("=================================================================");
  console.log(`AgentFlow ERC-7579 Modular & Low-Fee Volume Engine Deployment`);
  console.log(`Network  : ${network.name} (chainId: ${chainId})`);
  console.log(`Deployer : ${deployer.address}`);
  console.log("=================================================================");

  const isInkMainnet = chainId === INK_MAINNET.chainId;
  const isInkSepolia = chainId === INK_SEPOLIA.chainId;

  let entryPointAddress: string;
  if (isInkMainnet) {
    entryPointAddress = INK_MAINNET.entryPointV08;
  } else if (isInkSepolia) {
    entryPointAddress = INK_SEPOLIA.entryPointV08;
  } else {
    const mockEp = await deployContract("MockEntryPoint", [], isLocal);
    entryPointAddress = await mockEp.getAddress();
  }

  const PROTOCOL_TREASURY = process.env.PROTOCOL_TREASURY || deployer.address;
  const GAS_RESERVE_WALLET = process.env.GAS_RESERVE_WALLET || deployer.address;
  const OPS_WALLET = process.env.OPS_WALLET || deployer.address;

  const DEFAULT_FEE_BPS = Number(process.env.PROTOCOL_FEE_BPS || "5");       // 0.05% bridge/rebalance/paymaster
  const SWAP_FEE_BPS = Number(process.env.PROTOCOL_SWAP_FEE_BPS || "8");     // 0.08% DeFi swaps
  const VAULT_FEE_BPS = Number(process.env.PROTOCOL_VAULT_FEE_BPS || "5");   // 0.05% Yield deposits

  // 1. Central Revenue Vault & Volume Fee Tier Manager
  const sameTreasury =
    PROTOCOL_TREASURY.toLowerCase() === GAS_RESERVE_WALLET.toLowerCase() &&
    PROTOCOL_TREASURY.toLowerCase() === OPS_WALLET.toLowerCase();

  const revenueSplits = sameTreasury
    ? [{ recipient: PROTOCOL_TREASURY, shareBps: 10000 }]
    : [
        { recipient: PROTOCOL_TREASURY, shareBps: 7000 },
        { recipient: GAS_RESERVE_WALLET, shareBps: 2000 },
        { recipient: OPS_WALLET, shareBps: 1000 },
      ];

  const revenueVault = await deployContract("AgentFlowRevenueVault", [revenueSplits], isLocal);
  const revenueVaultAddr = await revenueVault.getAddress();

  const feeTierManager = await deployContract("AgentFlowFeeTierManager", [], isLocal);
  const feeTierManagerAddr = await feeTierManager.getAddress();

  // 2. Core ERC-4337 + ERC-7579 + EIP-7702 Account Implementation & CREATE2 Factory
  const accountImpl = await deployContract("AgentFlowAccount", [entryPointAddress], isLocal);
  const accountImplAddr = await accountImpl.getAddress();

  const factory = await deployContract("AgentFlowAccountFactory", [accountImplAddr], isLocal);
  const factoryAddr = await factory.getAddress();

  // 3. ERC-7579 Modules (Validator x2, Executor x2, Fallback, Hook)
  const ecdsaValidator = await deployContract("ECDSAValidator", [], isLocal);
  const smartSessions = await deployContract("SmartSessionsValidator", [], isLocal);
  const liquidityExecutor = await deployContract(
    "LiquidityGasExecutor",
    [revenueVaultAddr, DEFAULT_FEE_BPS],
    isLocal
  );
  const defiExecutor = await deployContract(
    "AgentDeFiExecutor",
    [revenueVaultAddr, SWAP_FEE_BPS, VAULT_FEE_BPS],
    isLocal
  );
  const callbackFallback = await deployContract("AgentCallbackFallback", [], isLocal);
  const spendingHook = await deployContract("SpendingLimitHook", [], isLocal);

  // 4. Ink L2 Integrations: Paymaster Adapter, EIP-7702 Helper, SuperchainERC20
  const paymasterAdapter = await deployContract(
    "InkPaymasterAdapter",
    [entryPointAddress, deployer.address, revenueVaultAddr, DEFAULT_FEE_BPS],
    isLocal
  );
  const eip7702Helper = await deployContract("EIP7702DelegationHelper", [], isLocal);
  const afUsd = await deployContract(
    "AgentFlowSuperchainERC20",
    [
      "AgentFlow Superchain USD",
      "afUSD",
      6,
      isInkMainnet || isInkSepolia ? INK_PREDEPLOYS.SUPERCHAIN_TOKEN_BRIDGE : ethers.ZeroAddress,
    ],
    isLocal
  );

  // 5. Post-deploy wiring (explicit gasLimit to avoid load-balanced RPC estimate lag)
  console.log("\nWiring modules, fee tiers & revenue authorizations...");
  const txOpts = isLocal ? {} : { gasLimit: 150_000 };
  const confs = isLocal ? 1 : 2;

  await (await defiExecutor.setFeeTierManager(feeTierManagerAddr, txOpts)).wait(confs);
  await (await liquidityExecutor.setFeeTierManager(feeTierManagerAddr, txOpts)).wait(confs);
  await (await feeTierManager.setAuthorizedRecorder(await defiExecutor.getAddress(), true, txOpts)).wait(confs);
  await (await feeTierManager.setAuthorizedRecorder(await liquidityExecutor.getAddress(), true, txOpts)).wait(confs);
  await (await paymasterAdapter.setMaxSponsoredGasWei(ethers.parseEther("0.005"), txOpts)).wait(confs);
  await (await revenueVault.setAuthorizedSource(await defiExecutor.getAddress(), true, txOpts)).wait(confs);
  await (await revenueVault.setAuthorizedSource(await liquidityExecutor.getAddress(), true, txOpts)).wait(confs);
  await (await revenueVault.setAuthorizedSource(await paymasterAdapter.getAddress(), true, txOpts)).wait(confs);

  const explorerBase = isInkMainnet
    ? INK_MAINNET.explorerUrl
    : isInkSepolia
      ? INK_SEPOLIA.explorerUrl
      : "";

  const summary = {
    network: network.name,
    chainId,
    deployedAt: new Date().toISOString(),
    deployer: deployer.address,
    explorerBase,
    entryPoint: entryPointAddress,
    canonicalInkPaymaster: INK_MAINNET.inkPublicPaymaster,
    canonicalSuperchainBridge: INK_PREDEPLOYS.SUPERCHAIN_TOKEN_BRIDGE,
    feeTiers: {
      tier0_standard: { minVolumeUsd: 0, swapBps: 8, vaultBps: 5, liquidityBps: 5 },
      tier1_proBot: { minVolumeUsd: 50_000, swapBps: 5, vaultBps: 3, liquidityBps: 3 },
      tier2_whaleBot: { minVolumeUsd: 500_000, swapBps: 2, vaultBps: 1, liquidityBps: 1 },
      paymasterProtocolFeeBps: DEFAULT_FEE_BPS,
      maxSponsoredGasWei: "0.005 ETH",
      revenueSplits,
    },
    contracts: {
      AgentFlowRevenueVault: revenueVaultAddr,
      AgentFlowFeeTierManager: feeTierManagerAddr,
      AgentFlowAccountImplementation: accountImplAddr,
      AgentFlowAccountFactory: factoryAddr,
      ECDSAValidator: await ecdsaValidator.getAddress(),
      SmartSessionsValidator: await smartSessions.getAddress(),
      LiquidityGasExecutor: await liquidityExecutor.getAddress(),
      AgentDeFiExecutor: await defiExecutor.getAddress(),
      AgentCallbackFallback: await callbackFallback.getAddress(),
      SpendingLimitHook: await spendingHook.getAddress(),
      InkPaymasterAdapter: await paymasterAdapter.getAddress(),
      EIP7702DelegationHelper: await eip7702Helper.getAddress(),
      AgentFlowSuperchainERC20: await afUsd.getAddress(),
    },
  };

  if (!isLocal) {
    const outDir = path.join(__dirname, "..", "deployments");
    fs.mkdirSync(outDir, { recursive: true });
    const outPath = path.join(outDir, `${network.name}-${chainId}.json`);
    fs.writeFileSync(outPath, JSON.stringify(summary, null, 2));
    console.log(`\nSaved live deployment manifest to: ${outPath}`);
  }

  console.log("\nDeployment Manifest:");
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
