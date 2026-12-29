import * as fs from "fs";
import * as path from "path";

const SOURCIFY_BASE = "https://sourcify.dev/server";

function loadExactBuildInfo(sourcePath: string, contractName: string) {
  const dbgPath = path.join(__dirname, "..", "artifacts", sourcePath, `${contractName}.dbg.json`);
  const dbg = JSON.parse(fs.readFileSync(dbgPath, "utf8"));
  const buildInfoPath = path.resolve(path.dirname(dbgPath), dbg.buildInfo);
  const raw = JSON.parse(fs.readFileSync(buildInfoPath, "utf8"));
  return {
    solcLongVersion: raw.solcLongVersion as string,
    input: raw.input,
  };
}

async function verifySourcify(
  name: string,
  sourcePath: string,
  contractName: string,
  address: string,
  chainId: number
): Promise<boolean> {
  const bi = loadExactBuildInfo(sourcePath, contractName);
  const res = await fetch(`${SOURCIFY_BASE}/verify/solc-json`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      address,
      chain: String(chainId),
      compilerVersion: bi.solcLongVersion,
      contractName,
      files: {
        "standard-input.json": JSON.stringify(bi.input),
      },
    }),
  });

  const text = await res.text();
  if (res.ok && (text.includes('"status":"perfect"') || text.includes('"status":"partial"') || text.includes("already verified"))) {
    const matchType = text.includes('"status":"perfect"') ? "EXACT MATCH" : "VERIFIED";
    console.log(`  [${matchType}] ${name.padEnd(28)} : ${address}`);
    return true;
  }
  console.log(`  [FAILED]      ${name.padEnd(28)} : HTTP ${res.status} -> ${text.slice(0, 140)}`);
  return false;
}

async function main() {
  const manifestPath = path.join(__dirname, "..", "deployments", "inkMainnet-57073.json");
  const m = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const c = m.contracts;

  console.log("=========================================================================");
  console.log("  Ink Mainnet (57073) Sourcify Verification (13 Production Contracts)");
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
    if (await verifySourcify(name, src, contractName, addr, 57073)) okCount++;
  }

  console.log(`\nSourcify Summary: ${okCount}/${targets.length} contracts verified on Ink Mainnet (57073).`);
  if (okCount !== targets.length) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
