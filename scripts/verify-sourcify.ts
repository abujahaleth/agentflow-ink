import * as fs from "fs";
import * as path from "path";

const SOURCIFY_V2 = "https://sourcify.dev/server/v2";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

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

async function isSourcifyVerified(chainId: number, address: string): Promise<boolean> {
  const res = await fetch(`${SOURCIFY_V2}/contract/${chainId}/${address}`);
  if (!res.ok) return false;
  const json: any = await res.json();
  return json?.match === "exact_match" || json?.match === "match";
}

async function verifySourcifyV2(
  name: string,
  sourcePath: string,
  contractName: string,
  address: string,
  chainId: number
): Promise<boolean> {
  if (await isSourcifyVerified(chainId, address)) {
    console.log(`  [VERIFIED] ${name.padEnd(28)} : ${address} (already verified)`);
    return true;
  }

  const bi = loadExactBuildInfo(sourcePath, contractName);
  const res = await fetch(`${SOURCIFY_V2}/verify/${chainId}/${address}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      stdJsonInput: bi.input,
      compilerVersion: bi.solcLongVersion,
      contractIdentifier: `${sourcePath}:${contractName}`,
    }),
  });

  const text = await res.text();
  if (!res.ok) {
    console.log(`  [FAILED]   ${name.padEnd(28)} : HTTP ${res.status} -> ${text.slice(0, 160)}`);
    return false;
  }

  let verificationId: string | undefined;
  try {
    verificationId = JSON.parse(text)?.verificationId;
  } catch {}

  for (let i = 0; i < 15; i++) {
    await sleep(2500);
    if (verificationId) {
      const jobRes = await fetch(`${SOURCIFY_V2}/verify/${verificationId}`);
      if (jobRes.ok) {
        const job: any = await jobRes.json();
        if (job?.isJobCompleted) {
          if (job?.contract?.match === "exact_match" || job?.contract?.match === "match") {
            console.log(`  [VERIFIED] ${name.padEnd(28)} : ${address} (${job.contract.match})`);
            return true;
          }
          console.log(`  [FAILED]   ${name.padEnd(28)} : ${JSON.stringify(job?.error || job).slice(0, 140)}`);
          return false;
        }
      }
    } else if (await isSourcifyVerified(chainId, address)) {
      console.log(`  [VERIFIED] ${name.padEnd(28)} : ${address}`);
      return true;
    }
  }

  console.log(`  [PENDING]  ${name.padEnd(28)} : ${address}`);
  return false;
}

async function main() {
  const manifestPath = path.join(__dirname, "..", "deployments", "inkMainnet-57073.json");
  const m = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const c = m.contracts;

  console.log("=========================================================================");
  console.log("  Ink Mainnet (57073) Sourcify v2 Verification (13 Production Contracts)");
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
    if (await verifySourcifyV2(name, src, contractName, addr, 57073)) okCount++;
  }

  console.log(`\nSourcify v2 Summary: ${okCount}/${targets.length} contracts verified on Ink Mainnet (57073).`);
  if (okCount !== targets.length) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
