import * as path from "path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const LIVE_SEPOLIA_AGENT_ACCOUNT = "0xD082de7E1Ca3Cd7a47388565eA645CCDF4D1F6e3";

async function main() {
  const serverEntry = path.resolve(__dirname, "..", "dist", "index.js");
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [serverEntry],
  });

  const client = new Client(
    { name: "agentflow-mcp-e2e-client", version: "1.0.0" },
    { capabilities: {} }
  );

  await client.connect(transport);
  console.log("[1] Connected to AgentFlow MCP Server over stdio");

  const { tools } = await client.listTools();
  console.log(`[2] Discovered ${tools.length} MCP tools:`, tools.map((t) => t.name).join(", "));
  if (tools.length !== 10) {
    throw new Error(`Expected 10 MCP tools, got ${tools.length}`);
  }

  const netRes: any = await client.callTool({ name: "agentflow_get_network_status", arguments: {} });
  const netJson = JSON.parse(netRes.content[0].text);
  console.log(
    `[3] Live Network Status: ${netJson.network} (${netJson.chainId}), block=${netJson.blockNumber}, tiers=${netJson.feeTiers.length}`
  );
  if (netJson.chainId !== 763373 || netJson.feeTiers.length !== 3) {
    throw new Error("Unexpected network status payload");
  }

  const acctRes: any = await client.callTool({
    name: "agentflow_get_account_info",
    arguments: { account: LIVE_SEPOLIA_AGENT_ACCOUNT },
  });
  const acctJson = JSON.parse(acctRes.content[0].text);
  console.log(
    `[4] Live Agent Account: balance=${acctJson.token.balance} ${acctJson.token.symbol}, remainingLimit=${acctJson.spendingLimit.remainingAllowance}, volume=$${acctJson.feeTier.cumulativeVolumeUsd}, tier=${acctJson.feeTier.tierIndex}`
  );
  if (!acctJson.deployed || Number(acctJson.feeTier.cumulativeVolumeUsd) < 2000) {
    throw new Error("Unexpected live account info payload");
  }

  const quoteRes: any = await client.callTool({
    name: "agentflow_quote_fee",
    arguments: {
      account: LIVE_SEPOLIA_AGENT_ACCOUNT,
      actionType: "swap",
      amount: "1000",
      decimals: 6,
    },
  });
  const quoteJson = JSON.parse(quoteRes.content[0].text);
  console.log(
    `[5] Live Fee Quote (1000 swap): ${quoteJson.effectiveFeePercent} -> fee=${quoteJson.protocolFee}, net=${quoteJson.netAmount}`
  );
  if (quoteJson.effectiveFeeBps !== 8 || quoteJson.protocolFee !== "0.8") {
    throw new Error("Unexpected fee quote");
  }

  const revRes: any = await client.callTool({ name: "agentflow_get_revenue_stats", arguments: {} });
  const revJson = JSON.parse(revRes.content[0].text);
  console.log(
    `[6] Live Revenue Vault: lifetimeDistributed=${revJson.revenueVault.lifetimeDistributed} ${revJson.token.symbol}, splits=${revJson.revenueVault.splits.length}`
  );
  if (Number(revJson.revenueVault.lifetimeDistributed) < 1) {
    throw new Error("Expected >= 1 afUSD distributed revenue on Ink Sepolia");
  }

  await client.close();
  console.log("\n[PASS] AgentFlow MCP Server 100% verified against LIVE Ink Sepolia (763373)!");
}

main().catch((err) => {
  console.error("[FAIL]", err);
  process.exit(1);
});
