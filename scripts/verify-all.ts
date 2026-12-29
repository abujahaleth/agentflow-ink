import * as fs from "fs";
import * as path from "path";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let BASE_URL = "https://explorer-sepolia.inkonchain.com/api/v2";

function loadExactBuildInfo(sourcePath: string, contractName: string): { solcLongVersion: string; input: any } {
  const dbgPath = path.join(
    __dirname,
    "..",
    "artifacts",
    sourcePath,
    `${contractName}.dbg.json`
  );
  const dbg = JSON.parse(fs.readFileSync(dbgPath, "utf8"));
  const buildInfoPath = path.resolve(path.dirname(dbgPath), dbg.buildInfo);
  const raw = JSON.parse(fs.readFileSync(buildInfoPath, "utf8"));
  return {
    solcLongVersion: raw.solcLongVersion,
    input: raw.input,
  };
}

async function isVerified(address: string): Promise<boolean> {
  const res = await fetch(`${BASE_URL}/smart-contracts/${address}`);
  if (!res.ok) return false;
  const json: any = await res.json();
  return Boolean(json?.is_verified);
}

async function verifyViaBlockscoutV2(
  name: string,
  sourcePath: string,
  contractName: string,
  address: string
): Promise<boolean> {
  if (await isVerified(address)) {
    console.log(`  [VERIFIED] ${name.padEnd(30)} : ${address} (already verified)`);
    return true;
  }

  const bi = loadExactBuildInfo(sourcePath, contractName);
  const compilerVersion = bi.solcLongVersion.startsWith("v")
    ? bi.solcLongVersion
    : `v${bi.solcLongVersion}`;

  const form = new FormData();
  form.append("compiler_version", compilerVersion);
  form.append("license_type", "mit");
  form.append("contract_name", `${sourcePath}:${contractName}`);
  form.append("autodetect_constructor_args", "true");
  form.append(
    "files[0]",
    new Blob([JSON.stringify(bi.input)], { type: "application/json" }),
    "standard-input.json"
  );

  const res = await fetch(
    `${BASE_URL}/smart-contracts/${address}/verification/via/standard-input`,
    {
      method: "POST",
      body: form,
    }
  );

  const text = await res.text();
  if (!res.ok) {
    console.error(`  [FAILED]   ${name.padEnd(30)} : HTTP ${res.status} -> ${text.slice(0, 160)}`);
    return false;
  }

  // Poll up to 45 seconds for viaIR compilation on Blockscout
  for (let i = 0; i < 15; i++) {
    await sleep(3000);
    if (await isVerified(address)) {
      console.log(`  [VERIFIED] ${name.padEnd(30)} : ${address}`);
      return true;
    }
  }

  console.log(`  [PENDING]  ${name.padEnd(30)} : ${address} (${text.slice(0, 80)})`);
  return false;
}

async function main() {
  const targetNet = process.env.VERIFY_NETWORK || "inkSepolia";
  const chainId = targetNet === "inkMainnet" ? 57073 : 763373;
  const manifestPath = path.join(__dirname, "..", "deployments", `${targetNet}-${chainId}.json`);
  const m = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  BASE_URL = `${m.explorerBase}/api/v2`;
  const c = m.contracts;

  console.log("=========================================================================");
  console.log(`  ${targetNet} (${chainId}) Blockscout v2 Verification (13 Contracts)`);
  console.log("=========================================================================\n");

  const targets: [string, string, string, string][] = [
    ["AgentFlowRevenueVault", "contracts/revenue/AgentFlowRevenueVault.sol", "AgentFlowRevenueVault", c.AgentFlowRevenueVault],
    ["AgentFlowFeeTierManager", "contracts/revenue/AgentFlowFeeTierManager.sol", "AgentFlowFeeTierManager", c.AgentFlowFeeTierManager],
    ["AgentFlowAccount", "contracts/core/AgentFlowAccount.sol", "AgentFlowAccount", c.AgentFlowAccountImplementation],
    ["AgentFlowAccountFactory", "contracts/core/AgentFlowAccountFactory.sol", "AgentFlowAccountFactory", c.AgentFlowAccountFactory],
    ["ECDSAValidator", "contracts/modules/validators/ECDSAValidator.sol", "ECDSAValidator", c.ECDSAValidator],
    ["SmartSessionsValidator", "contracts/modules/validators/SmartSessionsValidator.sol", "SmartSessionsValidator", c.SmartSessionsValidator],
    ["LiquidityGasExecutor", "contracts/modules/executors/LiquidityGasExecutor.sol", "LiquidityGasExecutor", c.LiquidityGasExecutor],
    ["AgentDeFiExecutor", "contracts/modules/executors/AgentDeFiExecutor.sol", "AgentDeFiExecutor", c.AgentDeFiExecutor],
    ["AgentCallbackFallback", "contracts/modules/fallbacks/AgentCallbackFallback.sol", "AgentCallbackFallback", c.AgentCallbackFallback],
    ["SpendingLimitHook", "contracts/modules/hooks/SpendingLimitHook.sol", "SpendingLimitHook", c.SpendingLimitHook],
    ["InkPaymasterAdapter", "contracts/ink/InkPaymasterAdapter.sol", "InkPaymasterAdapter", c.InkPaymasterAdapter],
    ["EIP7702DelegationHelper", "contracts/ink/EIP7702DelegationHelper.sol", "EIP7702DelegationHelper", c.EIP7702DelegationHelper],
    ["AgentFlowSuperchainERC20", "contracts/ink/AgentFlowSuperchainERC20.sol", "AgentFlowSuperchainERC20", c.AgentFlowSuperchainERC20],
  ];

  let okCount = 0;
  for (const [name, src, contractName, addr] of targets) {
    const ok = await verifyViaBlockscoutV2(name, src, contractName, addr);
    if (ok) okCount++;
  }

  console.log(`\nVerification Summary: ${okCount}/${targets.length} contracts verified on Ink Sepolia Blockscout.`);
  if (okCount !== targets.length) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
