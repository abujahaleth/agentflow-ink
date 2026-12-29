#!/usr/bin/env node
/**
 * AgentFlow — Autonomous Ink Mainnet (57073) Multi-DEX DCA & Guarded Swap Bot
 *
 * Aggregates Uniswap V4, Aero Slipstream, Velodrome Slipstream, Uniswap V3, Curve & InkySwap
 * via the AgentFlow Remote MCP / KyberSwap MetaAggregationRouterV2 with automatic
 * volume-tiered protocol fee routing (0.08% -> 0.02%) to AgentFlowRevenueVault.
 *
 * Usage:
 *   Dry-run quote (safe default, $0 gas):
 *     node examples/ink-dca-bot/index.mjs --in USDC --out WETH --amount 50
 *
 *   Live execution (requires OPERATOR_PRIVATE_KEY in .env):
 *     node examples/ink-dca-bot/index.mjs --in USDC --out WETH --amount 50 --slippage 50 --execute
 */

import { ethers } from "ethers";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "..", "..", ".env") });

const MCP_ENDPOINT = process.env.AGENTFLOW_MCP_URL || "https://agentflow-ink.vercel.app/api/mcp";
const INK_RPC = process.env.INK_MAINNET_RPC_URL || "https://rpc-gel.inkonchain.com";
const EXPLORER = "https://explorer.inkonchain.com";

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
  const tokenIn = String(getArg("--in", "USDC"));
  const tokenOut = String(getArg("--out", "WETH"));
  const amountIn = String(getArg("--amount", "50"));
  const slippageBps = Number(getArg("--slippage", "50"));
  const execute = process.argv.includes("--execute");
  const maxDailyUsd = Number(getArg("--max-usd", "500"));

  const pk = process.env.OPERATOR_PRIVATE_KEY || process.env.DEPLOYER_PRIVATE_KEY;
  const provider = new ethers.JsonRpcProvider(INK_RPC);
  const wallet = pk && pk.startsWith("0x") ? new ethers.Wallet(pk, provider) : null;
  const sender = String(getArg("--sender", wallet?.address || "0xD265F4825Ed20E4eEA24317a8Bc33075948E2698"));

  console.log("=========================================================================");
  console.log("  AGENTFLOW — AUTONOMOUS INK MAINNET (57073) MULTI-DEX DCA BOT");
  console.log("=========================================================================");
  console.log(`Mode       : ${execute ? "LIVE EXECUTION" : "DRY-RUN (Safe Simulation)"}`);
  console.log(`Pair       : ${amountIn} ${tokenIn} -> ${tokenOut}`);
  console.log(`Sender     : ${sender}`);
  console.log(`Guardrail  : Max Single Order $${maxDailyUsd} · Slippage ${(slippageBps / 100).toFixed(2)}%`);
  console.log(`MCP Server : ${MCP_ENDPOINT}\n`);

  const quote = await callMcp("agentflow_quote_dex_swap", {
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
  console.log(`  Fee Tier   : ${quote.agentflowFee.feePercent} ($${quote.agentflowFee.feeUsd}) -> RevenueVault`);
  console.log(`  vs MetaMask: +$${quote.agentflowFee.savingsVsMetaMaskUsd} saved\n`);

  if (quote.tokenIn.usd > maxDailyUsd) {
    throw new Error(
      `GUARDRAIL BLOCKED: Order size ($${quote.tokenIn.usd}) exceeds --max-usd ($${maxDailyUsd})`
    );
  }

  if (!execute) {
    console.log("[DRY-RUN COMPLETE] Pass --execute (with OPERATOR_PRIVATE_KEY in .env) to broadcast on Ink Mainnet.");
    return;
  }

  if (!wallet) {
    throw new Error("Live execution requires OPERATOR_PRIVATE_KEY in .env");
  }

  console.log("[BUILDING SWAP CALLDATA via AgentFlow MCP...]");
  const built = await callMcp("agentflow_build_swap_tx", {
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
        `Insufficient Native ETH balance. Need ${amountIn} ETH, have ${ethers.formatEther(ethBal)} ETH`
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
      console.log(`  Approve Tx: ${EXPLORER}/tx/${approveTx.hash}`);
    }
  }

  console.log(`Executing live swap on Ink Mainnet via [${built.dexRoutes.join(" + ")}]...`);
  const swapTx = await wallet.sendTransaction({
    to: router,
    data: swapStep.data,
    value: txValue,
  });
  const receipt = await swapTx.wait(1);

  console.log("\n[SUCCESS] Ink Mainnet Swap Confirmed!");
  console.log(`  Block      : #${receipt.blockNumber}`);
  console.log(`  Tx Hash    : ${EXPLORER}/tx/${swapTx.hash}`);
}

main().catch((err) => {
  console.error("\n[ERROR]", err.message || err);
  process.exit(1);
});
