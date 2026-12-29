import * as fs from "fs";
import * as path from "path";
import * as dotenv from "dotenv";
import { ethers } from "ethers";

// Load parent project .env first, then local mcp-server .env if present
dotenv.config({ path: path.resolve(__dirname, "..", "..", ".env") });
dotenv.config({ path: path.resolve(__dirname, "..", ".env") });

export interface DeployedManifest {
  network: string;
  chainId: number;
  deployer: string;
  explorerBase: string;
  entryPoint: string;
  canonicalInkPaymaster: string;
  canonicalSuperchainBridge: string;
  contracts: {
    AgentFlowRevenueVault: string;
    AgentFlowFeeTierManager: string;
    AgentFlowAccountImplementation: string;
    AgentFlowAccountFactory: string;
    ECDSAValidator: string;
    SmartSessionsValidator: string;
    LiquidityGasExecutor: string;
    AgentDeFiExecutor: string;
    AgentCallbackFallback: string;
    SpendingLimitHook: string;
    InkPaymasterAdapter: string;
    EIP7702DelegationHelper: string;
    AgentFlowSuperchainERC20: string;
  };
}

export interface AgentFlowRuntime {
  manifest: DeployedManifest;
  rpcUrl: string;
  provider: ethers.JsonRpcProvider;
  signer: ethers.Wallet | null;
}

export function loadRuntime(): AgentFlowRuntime {
  const targetNetwork = process.env.AGENTFLOW_NETWORK || "inkMainnet";
  const chainId = targetNetwork === "inkSepolia" ? 763373 : 57073;
  const manifestPath = path.resolve(
    __dirname,
    "..",
    "..",
    "deployments",
    `${targetNetwork}-${chainId}.json`
  );

  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Deployment manifest not found at ${manifestPath}`);
  }

  const manifest: DeployedManifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const rpcUrl =
    targetNetwork === "inkSepolia"
      ? process.env.INK_SEPOLIA_RPC_URL || "https://rpc-qnd-sepolia.inkonchain.com"
      : process.env.INK_MAINNET_RPC_URL || "https://rpc-gel.inkonchain.com";

  const provider = new ethers.JsonRpcProvider(rpcUrl);
  const pk = process.env.OPERATOR_PRIVATE_KEY || process.env.DEPLOYER_PRIVATE_KEY;
  const signer = pk && pk.startsWith("0x") ? new ethers.Wallet(pk, provider) : null;

  return { manifest, rpcUrl, provider, signer };
}
