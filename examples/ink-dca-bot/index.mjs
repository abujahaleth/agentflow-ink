#!/usr/bin/env node
/**
 * AgentFlow — Autonomous Multi-Chain EVM DCA & Guarded Swap Bot (v1.3.0)
 *
 * Supported Chains ($0 Deploy, Audited KyberSwap Multi-DEX Aggregation):
 *   --chain ink       (Ink Mainnet — 57073, default)
 *   --chain base      (Base — 8453)
 *   --chain arbitrum  (Arbitrum One — 42161)
 *   --chain optimism  (OP Mainnet — 10)
 *
 * Usage:
 *   Safe dry-run quote ($0 gas):
 *     node examples/ink-dca-bot/index.mjs --chain base --in ETH --out USDC --amount 0.05
 *     node examples/ink-dca-bot/index.mjs --chain arbitrum --in USDC --out WBTC --amount 100
 *
 *   Live execution (requires OPERATOR_PRIVATE_KEY in .env):
 *     node examples/ink-dca-bot/index.mjs --chain base --in USDC --out ETH --amount 25 --execute
 */

import { ethers } from "ethers";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "..", "..", ".env") });

const MCP_ENDPOINT = process.env.AGENTFLOW_MCP_URL || "https://agentflow-ink.vercel.app/api/mcp";

const CHAIN_META = {
  ink: {
    name: "Ink Mainnet (57073)",
    rpc: process.env.INK_MAINNET_RPC_URL || "https://rpc-gel.inkonchain.com",
    explorer: "https://explorer.inkonchain.com",
  },
  base: {
    name: "Base (8453)",
    rpc: process.env.BASE_RPC_URL || "https://mainnet.base.org",
    explorer: "https://basescan.org",
  },
  arbitrum: {
    name: "Arbitrum One (42161)",
    rpc: process.env.ARBITRUM_RPC_URL || "https://arb1.arbitrum.io/rpc",
    explorer: "https://arbiscan.io",
  },
  optimism: {
    name: "OP Mainnet (10)",
    rpc: process.env.OPTIMISM_RPC_URL || "https://mainnet.optimism.io",
    explorer: "https://optimistic.etherscan.io",
  },
};

function getArg(flag, fallback = null) {
  const idx = process.argv.indexOf(flag);
  if (idx === -1) return fallback;
  return process.argv[idx + 1] ?? true;
}

async function callMcp(toolName, args) {
  const res = await fetch(MCP_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: Date.now(),
      method: "tools/call",
      params: { name: toolName, arguments: args },
    }),
  });
  const json = await res.json();
  if (json.error) throw new Error(json.error.message || "MCP call failed");
  const text = json.result?.content?.[0]?.text;
  if (!text) throw new Error("Empty MCP tool response");
  return JSON.parse(text);
}

async function main() {
  const chain = String(getArg("--chain", "ink")).toLowerCase();
  const meta = CHAIN_META[chain];
  if (!meta) throw new Error(`Unsupported --chain '${chain}'. Use: ink, base, arbitrum, optimism`);

  const tokenIn = String(getArg("--in", "USDC"));
  const tokenOut = String(getArg("--out", "ETH"));
  const amountIn = String(getArg("--amount", "50"));
  const slippageBps = Number(getArg("--slippage", "50"));
  const execute = process.argv.includes("--execute");
  const maxDailyUsd = Number(getArg("--max-usd", "500"));

  const pk = process.env.OPERATOR_PRIVATE_KEY || process.env.DEPLOYER_PRIVATE_KEY;
  const provider = new ethers.JsonRpcProvider(meta.rpc);
  const wallet = pk && pk.startsWith("0x") ? new ethers.Wallet(pk, provider) : null;
  const sender = String(getArg("--sender", wallet?.address || "0xD265F4825Ed20E4eEA24317a8Bc33075948E2698"));

  console.log("=========================================================================");
  console.log(`  AGENTFLOW — MULTI-CHAIN AUTONOMOUS DCA BOT (${meta.name})`);
  console.log("=========================================================================");
  console.log(`Mode       : ${execute ? "LIVE EXECUTION" : "DRY-RUN (Safe Simulation)"}`);
  console.log(`Chain      : ${meta.name}`);
  console.log(`Pair       : ${amountIn} ${tokenIn} -> ${tokenOut}`);
  console.log(`Sender     : ${sender}`);
  console.log(`Guardrail  : Max Single Order $${maxDailyUsd} · Slippage ${(slippageBps / 100).toFixed(2)}%`);
  console.log(`MCP Server : ${MCP_ENDPOINT}\n`);

  const quote = await callMcp("agentflow_quote_dex_swap", {
    chain,
    tokenIn,
    tokenOut,
    amountIn,
    account: sender,
  });

  console.log("[LIVE QUOTE]");
  console.log(`  Input      : ${quote.tokenIn.amount} ${quote.tokenIn.symbol} (~$${quote.tokenIn.usd})`);
  console.log(`  Output     : ${quote.tokenOut.amount} ${quote.tokenOut.symbol} (~$${quote.tokenOut.usd})`);
  console.log(`  Rate       : ${quote.effectiveRate}`);
  console.log(`  DEX Routes : ${quote.dexRoutes.join(" + ")}`);
  console.log(`  Fee Tier   : ${quote.agentflowFee.feePercent} ($${quote.agentflowFee.feeUsd}) -> ${quote.agentflowFee.feeReceiverLabel}`);
  console.log(`  vs MetaMask: +$${quote.agentflowFee.savingsVsMetaMaskUsd} saved\n`);

  if (quote.tokenIn.usd > maxDailyUsd) {
    throw new Error(
      `GUARDRAIL BLOCKED: Order size ($${quote.tokenIn.usd}) exceeds --max-usd ($${maxDailyUsd})`
    );
  }

  if (!execute) {
    console.log(`[DRY-RUN COMPLETE] Pass --execute (with OPERATOR_PRIVATE_KEY in .env) to broadcast on ${meta.name}.`);
    return;
  }

  if (!wallet) {
    throw new Error("Live execution requires OPERATOR_PRIVATE_KEY in .env");
  }

  console.log("[BUILDING SWAP CALLDATA via AgentFlow MCP...]");
  const built = await callMcp("agentflow_build_swap_tx", {
    chain,
    tokenIn,
    tokenOut,
    amountIn,
    sender: wallet.address,
    recipient: wallet.address,
    slippageBps,
  });

  const swapStep = built.transactions.find((t) => t.action === "swap");
  const router = swapStep.to;
  const amountRaw = BigInt(built.tokenIn.amountRaw);
  const txValue = BigInt(swapStep.value || "0");

  if (built.tokenIn.isNative) {
    const ethBal = await provider.getBalance(wallet.address);
    if (ethBal < amountRaw) {
      throw new Error(
        `Insufficient Native ETH balance on ${meta.name}. Need ${amountIn} ETH, have ${ethers.formatEther(ethBal)} ETH`
      );
    }
  } else {
    const erc20 = new ethers.Contract(
      built.tokenIn.address,
      [
        "function balanceOf(address) view returns (uint256)",
        "function allowance(address,address) view returns (uint256)",
        "function approve(address,uint256) returns (bool)",
      ],
      wallet
    );

    const balance = await erc20.balanceOf(wallet.address);
    if (balance < amountRaw) {
      throw new Error(
        `Insufficient ${built.tokenIn.symbol} balance. Need ${amountIn}, have ${ethers.formatUnits(balance, quote.tokenIn.decimals)}`
      );
    }

    const allowance = await erc20.allowance(wallet.address, router);
    if (allowance < amountRaw) {
      console.log(`Approving ${amountIn} ${built.tokenIn.symbol} to ${router}...`);
      const approveTx = await erc20.approve(router, amountRaw);
      await approveTx.wait(1);
      console.log(`  Approve Tx: ${meta.explorer}/tx/${approveTx.hash}`);
    }
  }

  console.log(`Executing live swap on ${meta.name} via [${built.dexRoutes.join(" + ")}]...`);
  const swapTx = await wallet.sendTransaction({
    to: router,
    data: swapStep.data,
    value: txValue,
  });
  const receipt = await swapTx.wait(1);

  console.log(`\n[SUCCESS] ${meta.name} Swap Confirmed!`);
  console.log(`  Block      : #${receipt.blockNumber}`);
  console.log(`  Tx Hash    : ${meta.explorer}/tx/${swapTx.hash}`);
}

main().catch((err) => {
  console.error("\n[ERROR]", err.message || err);
  process.exit(1);
});
