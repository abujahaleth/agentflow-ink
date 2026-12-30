#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { ethers } from "ethers";
import { AGENTFLOW_ABIS } from "./abis";
import { loadRuntime } from "./config";

const runtime = loadRuntime();
const { manifest, provider, signer } = runtime;
const C = manifest.contracts;
const DEFAULT_TOKEN =
  manifest.chainId === 57073
    ? "0xF1815bd50389c46847f0Bda824eC8da914045D14" // Bridged USDC.e on Ink Mainnet
    : C.AgentFlowSuperchainERC20;
const DEFAULT_PAYMASTER = manifest.canonicalInkPaymaster;

const server = new Server(
  { name: "agentflow-ink-mcp", version: "1.3.0" },
  { capabilities: { tools: {} } }
);

const PROTOCOL_TREASURY = "0x137D04E3e3C4AbBf3c2680744a9b5Cec327031d8";
const KYBER_META_ROUTER_V2 = "0x6131B5fae19EA4f9D964eAc0408E4408b66337b5";
const NATIVE_ETH_SENTINEL = "0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE";

type TokenMeta = { symbol: string; address: string; decimals: number; isNative?: boolean };
type ChainConfig = {
  key: string;
  name: string;
  chainId: number;
  kyberSlug: string;
  rpcUrl: string;
  explorer: string;
  feeReceiver: string;
  tokens: Record<string, TokenMeta>;
};

const MULTI_CHAINS: Record<string, ChainConfig> = {
  ink: {
    key: "ink",
    name: "Ink Mainnet",
    chainId: 57073,
    kyberSlug: "ink",
    rpcUrl: runtime.rpcUrl,
    explorer: "https://explorer.inkonchain.com",
    feeReceiver: C.AgentFlowRevenueVault,
    tokens: {
      ETH: { symbol: "ETH", address: NATIVE_ETH_SENTINEL, decimals: 18, isNative: true },
      USDC: { symbol: "USDC", address: "0x2D270e6886d130D724215A266106e6832161EAEd", decimals: 6 },
      "USDC.E": { symbol: "USDC.e", address: "0xF1815bd50389c46847f0Bda824eC8da914045D14", decimals: 6 },
      USDC_E: { symbol: "USDC.e", address: "0xF1815bd50389c46847f0Bda824eC8da914045D14", decimals: 6 },
      USDT0: { symbol: "USD₮0", address: "0x0200C29006150606B650577BBE7B6248F58470c1", decimals: 6 },
      USDT: { symbol: "USD₮0", address: "0x0200C29006150606B650577BBE7B6248F58470c1", decimals: 6 },
      USDG: { symbol: "USDG", address: "0xe343167631d89B6Ffc58B88d6b7fB0228795491D", decimals: 6 },
      WETH: { symbol: "WETH", address: "0x4200000000000000000000000000000000000006", decimals: 18 },
      KBTC: { symbol: "kBTC", address: "0x73E0C0d45E048D25Fc26Fa3159b0aA04BfA4Db98", decimals: 8 },
      BTC: { symbol: "kBTC", address: "0x73E0C0d45E048D25Fc26Fa3159b0aA04BfA4Db98", decimals: 8 },
    },
  },
  base: {
    key: "base",
    name: "Base",
    chainId: 8453,
    kyberSlug: "base",
    rpcUrl: process.env.BASE_RPC_URL || "https://mainnet.base.org",
    explorer: "https://basescan.org",
    feeReceiver: PROTOCOL_TREASURY,
    tokens: {
      ETH: { symbol: "ETH", address: NATIVE_ETH_SENTINEL, decimals: 18, isNative: true },
      USDC: { symbol: "USDC", address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", decimals: 6 },
      USDT: { symbol: "USDT", address: "0xfde4C96c8593536E31F229EA8f37b2ADa2699bb2", decimals: 6 },
      WETH: { symbol: "WETH", address: "0x4200000000000000000000000000000000000006", decimals: 18 },
      CBBTC: { symbol: "cbBTC", address: "0xcbB7C0000aB88B473b1f5aFd9ef808440eed33Bf", decimals: 8 },
      BTC: { symbol: "cbBTC", address: "0xcbB7C0000aB88B473b1f5aFd9ef808440eed33Bf", decimals: 8 },
      AERO: { symbol: "AERO", address: "0x940181a94A35A4569E4529A3CDfB74e38FD98631", decimals: 18 },
    },
  },
  arbitrum: {
    key: "arbitrum",
    name: "Arbitrum One",
    chainId: 42161,
    kyberSlug: "arbitrum",
    rpcUrl: process.env.ARBITRUM_RPC_URL || "https://arb1.arbitrum.io/rpc",
    explorer: "https://arbiscan.io",
    feeReceiver: PROTOCOL_TREASURY,
    tokens: {
      ETH: { symbol: "ETH", address: NATIVE_ETH_SENTINEL, decimals: 18, isNative: true },
      USDC: { symbol: "USDC", address: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831", decimals: 6 },
      USDT: { symbol: "USDT", address: "0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9", decimals: 6 },
      WETH: { symbol: "WETH", address: "0x82aF49447D8a07e3bd95BD0d56f35241523fBab1", decimals: 18 },
      WBTC: { symbol: "WBTC", address: "0x2f2a2543B76A4166549F7aaB2e75Bef0aefC5B0f", decimals: 8 },
      BTC: { symbol: "WBTC", address: "0x2f2a2543B76A4166549F7aaB2e75Bef0aefC5B0f", decimals: 8 },
      ARB: { symbol: "ARB", address: "0x912CE59144191C1204E64559FE8253a0e49E6548", decimals: 18 },
    },
  },
  optimism: {
    key: "optimism",
    name: "OP Mainnet",
    chainId: 10,
    kyberSlug: "optimism",
    rpcUrl: process.env.OPTIMISM_RPC_URL || "https://mainnet.optimism.io",
    explorer: "https://optimistic.etherscan.io",
    feeReceiver: PROTOCOL_TREASURY,
    tokens: {
      ETH: { symbol: "ETH", address: NATIVE_ETH_SENTINEL, decimals: 18, isNative: true },
      USDC: { symbol: "USDC", address: "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85", decimals: 6 },
      USDT: { symbol: "USDT", address: "0x94b008aA00579c1307B0EF2c499aD98a8ce58e58", decimals: 6 },
      WETH: { symbol: "WETH", address: "0x4200000000000000000000000000000000000006", decimals: 18 },
      WBTC: { symbol: "WBTC", address: "0x68f180fcCe6836688e9084f035309E29Bf0A2095", decimals: 8 },
      BTC: { symbol: "WBTC", address: "0x68f180fcCe6836688e9084f035309E29Bf0A2095", decimals: 8 },
      OP: { symbol: "OP", address: "0x4200000000000000000000000000000000000042", decimals: 18 },
    },
  },
};

function resolveChainConfig(chainArg?: unknown): ChainConfig {
  const key = String(chainArg || "ink").trim().toLowerCase();
  if (key === "ink" || key === "inkmainnet" || key === "57073") return MULTI_CHAINS.ink;
  if (key === "base" || key === "8453") return MULTI_CHAINS.base;
  if (key === "arbitrum" || key === "arb" || key === "42161") return MULTI_CHAINS.arbitrum;
  if (key === "optimism" || key === "op" || key === "10") return MULTI_CHAINS.optimism;
  throw new Error(`Unsupported chain '${chainArg}'. Use: ink, base, arbitrum, optimism`);
}

async function resolveTokenForChain(chainCfg: ChainConfig, input: string): Promise<TokenMeta> {
  const key = String(input || "").trim().toUpperCase();
  if (chainCfg.tokens[key]) return chainCfg.tokens[key];
  if (ethers.isAddress(input)) {
    const addr = ethers.getAddress(input);
    if (addr.toLowerCase() === NATIVE_ETH_SENTINEL.toLowerCase()) return chainCfg.tokens.ETH;
    const known = Object.values(chainCfg.tokens).find(
      (t) => t.address.toLowerCase() === addr.toLowerCase()
    );
    if (known) return known;
    const chainProvider = chainCfg.key === "ink" ? provider : new ethers.JsonRpcProvider(chainCfg.rpcUrl);
    const erc = new ethers.Contract(addr, AGENTFLOW_ABIS.ERC20, chainProvider);
    const [symbol, decimals] = await Promise.all([
      erc.symbol().catch(() => addr.slice(0, 6)),
      erc.decimals().catch(() => 18),
    ]);
    return { symbol, address: addr, decimals: Number(decimals), isNative: false };
  }
  const syms = [...new Set(Object.values(chainCfg.tokens).map((t) => t.symbol))].join(", ");
  throw new Error(`Unknown token '${input}' on ${chainCfg.name}. Supported: ${syms}, or any 0x address.`);
}

async function fetchKyberChainRoute(
  chainCfg: ChainConfig,
  tokenInAddr: string,
  tokenOutAddr: string,
  amountInRaw: bigint,
  feeBps: number
) {
  const params = new URLSearchParams({
    tokenIn: tokenInAddr,
    tokenOut: tokenOutAddr,
    amountIn: amountInRaw.toString(),
    feeAmount: String(feeBps),
    feeReceiver: chainCfg.feeReceiver,
    isInBps: "true",
    chargeFeeBy: "currency_in",
  });
  const res = await fetch(
    `https://aggregator-api.kyberswap.com/${chainCfg.kyberSlug}/api/v1/routes?${params.toString()}`,
    { headers: { "x-client-id": "agentflow-multichain" } }
  );
  const json: any = await res.json();
  if (!res.ok || !json?.data?.routeSummary) {
    throw new Error(json?.message || `No liquid ${chainCfg.name} DEX route found for this pair`);
  }
  return json.data;
}

const ACTION_MAP: Record<string, number> = {
  swap: 0,
  vault: 1,
  liquidity: 2,
};

function okJson(payload: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(payload, null, 2) }],
  };
}

function errJson(message: string) {
  return {
    isError: true,
    content: [{ type: "text" as const, text: JSON.stringify({ error: message }, null, 2) }],
  };
}

function requireAddress(val: unknown, field: string): string {
  if (typeof val !== "string" || !ethers.isAddress(val)) {
    throw new Error(`Invalid EVM address for '${field}'`);
  }
  return ethers.getAddress(val);
}

function requireSigner(): ethers.Wallet {
  if (!signer) {
    throw new Error(
      "Write operation requires OPERATOR_PRIVATE_KEY or DEPLOYER_PRIVATE_KEY in environment."
    );
  }
  return signer;
}

const TOOLS = [
  {
    name: "agentflow_get_network_status",
    title: "Get Ink L2 Network & Protocol Status",
    description:
      "Read-only status check for Ink L2 Mainnet (chain ID 57073). Returns the latest block number, live gas price in Gwei, active 3-tier volume fee schedule (0.08% to 0.02%), whether a local signer is configured for write operations, and all 13 Sourcify-verified AgentFlow smart contract addresses. Use this first to verify connectivity and inspect contract deployments.",
    annotations: {
      title: "Get Ink L2 Network & Protocol Status",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "agentflow_get_account_info",
    title: "Inspect ERC-7579 Agent Account",
    description:
      "Read-only inspection of an ERC-7579 AgentFlow smart account on Ink Mainnet (chain ID 57073). Returns native ETH and ERC-20 token balances, installed ERC-7579 validator/executor/hook modules, remaining daily spending cap from SpendingLimitHook, cumulative volume, active discounted fee tier, and EIP-7702 delegation status.",
    annotations: {
      title: "Inspect ERC-7579 Agent Account",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      properties: {
        account: {
          type: "string",
          description:
            "Checksummed or lowercase 0x-prefixed EVM address of the ERC-7579 AgentFlow smart account on Ink Mainnet (42 characters, e.g. '0xD265F4825Ed20E4eEA24317a8Bc33075948E2698').",
        },
        token: {
          type: "string",
          description:
            "Optional 0x-prefixed ERC-20 token contract address on Ink Mainnet to query balance and spending limit for. Defaults to Ink Mainnet USDC.e.",
        },
      },
      required: ["account"],
      additionalProperties: false,
    },
  },
  {
    name: "agentflow_get_revenue_stats",
    title: "Get Protocol Revenue Stats",
    description:
      "Read-only query of live on-chain protocol fees accumulated and distributed across AgentFlowRevenueVault, LiquidityGasExecutor, and InkPaymasterAdapter on Ink Mainnet. Returns pending uncollected balances, total distributed revenue, and configured recipient split shares.",
    annotations: {
      title: "Get Protocol Revenue Stats",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      properties: {
        token: {
          type: "string",
          description:
            "Optional 0x-prefixed ERC-20 revenue token address on Ink Mainnet. Defaults to Ink Mainnet USDC.e.",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "agentflow_quote_fee",
    title: "Quote Volume-Tiered Protocol Fee",
    description:
      "Read-only on-chain calculation of the exact volume-discounted AgentFlow protocol fee and net post-fee amount for an autonomous agent account on Ink Mainnet. Queries AgentFlowFeeTierManager for the account's active tier.",
    annotations: {
      title: "Quote Volume-Tiered Protocol Fee",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      properties: {
        account: {
          type: "string",
          description:
            "0x-prefixed EVM address of the agent smart account or wallet whose cumulative volume tier should be queried (e.g. '0xD265F4825Ed20E4eEA24317a8Bc33075948E2698').",
        },
        actionType: {
          type: "string",
          enum: ["swap", "vault", "liquidity"],
          description:
            "Protocol operation category used to select the fee schedule: 'swap' for DEX swaps, 'vault' for ERC-4626 yield deposits, or 'liquidity' for autonomous rebalancing transfers.",
        },
        amount: {
          type: "string",
          description:
            "Human-readable gross token amount as a decimal string before fee deduction (e.g. '1000' or '250.5').",
        },
        decimals: {
          type: "number",
          minimum: 0,
          maximum: 18,
          default: 6,
          description:
            "ERC-20 token decimal precision used to scale 'amount' into base units (e.g. 6 for USDC/USDT, 18 for WETH/ETH). Defaults to 6.",
        },
      },
      required: ["account", "actionType", "amount"],
      additionalProperties: false,
    },
  },
  {
    name: "agentflow_create_agent_account",
    title: "Deploy ERC-7579 Agent Smart Account",
    description:
      "On-chain write operation (requires OPERATOR_PRIVATE_KEY or DEPLOYER_PRIVATE_KEY). Deploys a deterministic CREATE2 ERC-7579 AgentFlow smart account on Ink Mainnet pre-installed with ECDSAValidator, SmartSessions, LiquidityGasExecutor, AgentDeFiExecutor, and SpendingLimitHook with a configurable daily cap and recipient whitelist. Returns the deployed account address and transaction hash.",
    annotations: {
      title: "Deploy ERC-7579 Agent Smart Account",
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      properties: {
        ownerAddress: {
          type: "string",
          description:
            "Optional 0x-prefixed EVM address that owns the smart account and controls ECDSA validation. Defaults to the configured signer address.",
        },
        operatorAddress: {
          type: "string",
          description:
            "Optional 0x-prefixed EVM address authorized to trigger automated executor operations. Defaults to ownerAddress.",
        },
        sessionKeyAddress: {
          type: "string",
          description:
            "Optional 0x-prefixed EVM address registered as a scoped SmartSessions key for delegated agent signing. Defaults to operatorAddress.",
        },
        dailyLimitAmount: {
          type: "string",
          default: "10000",
          description:
            "Human-readable 24-hour maximum spend cap enforced by SpendingLimitHook in token units (e.g. '10000' for 10,000 USDC.e). Defaults to '10000'.",
        },
        token: {
          type: "string",
          description:
            "Optional 0x-prefixed ERC-20 token contract address on Ink Mainnet governed by the daily spending limit. Defaults to Ink Mainnet USDC.e.",
        },
        whitelistEnabled: {
          type: "boolean",
          default: true,
          description:
            "Whether SpendingLimitHook restricts outgoing transfers exclusively to whitelistedRecipients. Defaults to true for safety.",
        },
        whitelistedRecipients: {
          type: "array",
          items: { type: "string" },
          description:
            "Optional array of 0x-prefixed EVM recipient addresses initially allowed when whitelistEnabled is true.",
        },
        saltLabel: {
          type: "string",
          description:
            "Optional human-readable label hashed into the CREATE2 deployment salt for deterministic account generation (e.g. 'treasury-agent-v1'). Defaults to a timestamped label.",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "agentflow_rebalance_liquidity",
    title: "Execute Autonomous Liquidity Rebalance",
    description:
      "On-chain write operation (requires OPERATOR_PRIVATE_KEY or DEPLOYER_PRIVATE_KEY). Executes an ERC-20 liquidity transfer from an Ink Mainnet ERC-7579 AgentFlow account via LiquidityGasExecutor, automatically enforcing SpendingLimitHook caps and routing the volume-tiered protocol fee to AgentFlowRevenueVault. Returns transaction hash and gas metrics.",
    annotations: {
      title: "Execute Autonomous Liquidity Rebalance",
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      properties: {
        account: {
          type: "string",
          description:
            "0x-prefixed EVM address of the source ERC-7579 AgentFlow smart account on Ink Mainnet.",
        },
        destination: {
          type: "string",
          description:
            "0x-prefixed EVM recipient address receiving the net rebalanced tokens (must be whitelisted if SpendingLimitHook whitelist is enabled).",
        },
        amount: {
          type: "string",
          description:
            "Human-readable gross token amount to rebalance as a decimal string (e.g. '500' or '12.5').",
        },
        token: {
          type: "string",
          description:
            "Optional 0x-prefixed ERC-20 token contract address on Ink Mainnet to transfer. Defaults to Ink Mainnet USDC.e.",
        },
        decimals: {
          type: "number",
          minimum: 0,
          maximum: 18,
          default: 6,
          description:
            "Token decimal precision used to parse 'amount' into base units (e.g. 6 for USDC.e, 18 for WETH). Defaults to 6.",
        },
      },
      required: ["account", "destination", "amount"],
      additionalProperties: false,
    },
  },
  {
    name: "agentflow_execute_swap",
    title: "Execute Agent Smart Account DEX Swap",
    description:
      "On-chain write operation (requires OPERATOR_PRIVATE_KEY or DEPLOYER_PRIVATE_KEY). Executes a slippage-protected multi-hop ERC-20 DEX swap from an ERC-7579 AgentFlow smart account on Ink Mainnet through AgentDeFiExecutor, streaming the volume-tiered protocol fee directly into AgentFlowRevenueVault. For multi-chain swaps with automatic KyberSwap routing and dry-run calldata generation, prefer agentflow_smart_swap.",
    annotations: {
      title: "Execute Agent Smart Account DEX Swap",
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      properties: {
        account: {
          type: "string",
          description:
            "0x-prefixed EVM address of the ERC-7579 AgentFlow smart account executing the swap on Ink Mainnet.",
        },
        router: {
          type: "string",
          description:
            "0x-prefixed EVM address of the Uniswap V2-compatible DEX router contract on Ink Mainnet.",
        },
        path: {
          type: "array",
          items: { type: "string" },
          minItems: 2,
          description:
            "Ordered array of at least 2 0x-prefixed ERC-20 token addresses representing the swap route from input token (index 0) to output token (last index).",
        },
        amountIn: {
          type: "string",
          description:
            "Human-readable gross input token amount as a decimal string (e.g. '100' or '0.05').",
        },
        minAmountOut: {
          type: "string",
          description:
            "Minimum acceptable human-readable output token amount for slippage protection; transaction reverts if output is lower.",
        },
        decimalsIn: {
          type: "number",
          minimum: 0,
          maximum: 18,
          default: 6,
          description:
            "Decimal precision of the input token (path[0]). Defaults to 6.",
        },
        decimalsOut: {
          type: "number",
          minimum: 0,
          maximum: 18,
          default: 18,
          description:
            "Decimal precision of the output token (last entry of path). Defaults to 18.",
        },
        deadlineSecondsFromNow: {
          type: "number",
          minimum: 30,
          maximum: 3600,
          default: 300,
          description:
            "Transaction expiration window in seconds from current wall-clock time (e.g. 300 for 5 minutes). Defaults to 300.",
        },
      },
      required: ["account", "router", "path", "amountIn", "minAmountOut"],
      additionalProperties: false,
    },
  },
  {
    name: "agentflow_deposit_yield",
    title: "Deposit Agent Liquidity into ERC-4626 Vault",
    description:
      "On-chain write operation (requires OPERATOR_PRIVATE_KEY or DEPLOYER_PRIVATE_KEY). Deposits idle ERC-20 liquidity from an Ink Mainnet ERC-7579 AgentFlow smart account into an ERC-4626 yield vault via AgentDeFiExecutor while automatically collecting the volume-tiered protocol fee and enforcing SpendingLimitHook rules.",
    annotations: {
      title: "Deposit Agent Liquidity into ERC-4626 Vault",
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      properties: {
        account: {
          type: "string",
          description:
            "0x-prefixed EVM address of the ERC-7579 AgentFlow smart account supplying the deposit on Ink Mainnet.",
        },
        vault: {
          type: "string",
          description:
            "0x-prefixed EVM contract address of the target ERC-4626 tokenized yield vault on Ink Mainnet.",
        },
        asset: {
          type: "string",
          description:
            "0x-prefixed EVM address of the underlying ERC-20 asset accepted by the ERC-4626 vault.",
        },
        amount: {
          type: "string",
          description:
            "Human-readable gross asset amount to deposit as a decimal string (e.g. '500' or '1000.25').",
        },
        decimals: {
          type: "number",
          minimum: 0,
          maximum: 18,
          default: 6,
          description:
            "Decimal precision of the underlying ERC-20 asset (e.g. 6 for USDC.e, 18 for WETH). Defaults to 6.",
        },
      },
      required: ["account", "vault", "asset", "amount"],
      additionalProperties: false,
    },
  },
  {
    name: "agentflow_bridge_superchain",
    title: "Bridge SuperchainERC20 Across OP Stack",
    description:
      "On-chain write operation (requires OPERATOR_PRIVATE_KEY or DEPLOYER_PRIVATE_KEY). Bridges SuperchainERC20 (ERC-7802) tokens from an Ink Mainnet ERC-7579 AgentFlow smart account to another OP Stack Superchain network via the canonical SuperchainTokenBridge predeploy (0x4200000000000000000000000000000000000028).",
    annotations: {
      title: "Bridge SuperchainERC20 Across OP Stack",
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      properties: {
        account: {
          type: "string",
          description:
            "0x-prefixed EVM address of the source ERC-7579 AgentFlow smart account on Ink Mainnet.",
        },
        recipient: {
          type: "string",
          description:
            "0x-prefixed EVM address that will receive the bridged tokens on the destination OP Stack chain.",
        },
        amount: {
          type: "string",
          description:
            "Human-readable token amount to bridge as a decimal string (e.g. '250').",
        },
        destinationChainId: {
          type: "number",
          description:
            "Numeric EVM chain ID of the target OP Stack Superchain network (e.g. 10 for OP Mainnet, 8453 for Base, 130 for Unichain).",
        },
        token: {
          type: "string",
          description:
            "Optional 0x-prefixed SuperchainERC20 (ERC-7802) token address on Ink Mainnet. Defaults to Ink Mainnet USDC.e.",
        },
        decimals: {
          type: "number",
          minimum: 0,
          maximum: 18,
          default: 6,
          description:
            "Decimal precision of the bridged ERC-20 token. Defaults to 6.",
        },
      },
      required: ["account", "recipient", "amount", "destinationChainId"],
      additionalProperties: false,
    },
  },
  {
    name: "agentflow_get_ink_prices",
    title: "Get Multi-Chain Live DEX Token Prices",
    description:
      "Fetches a live USD spot price snapshot for major tokens (ETH, USDC, USDT/USDT0, kBTC/cbBTC/WBTC, AERO/ARB/OP) sampled directly from executable multi-DEX liquidity (not delayed oracles) with no API key required. Returns a JSON object with chain metadata, timestamp, and a symbol-keyed 'prices' map of { priceUsdc, source } entries. Use this for quick reference prices or portfolio valuation; do not use it for trade-size quotes with price impact or protocol fees (use agentflow_quote_dex_swap instead, or agentflow_smart_swap to build or execute a swap).",
    annotations: {
      title: "Get Multi-Chain Live DEX Token Prices",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      properties: {
        chain: {
          type: "string",
          enum: ["ink", "base", "arbitrum", "optimism"],
          default: "ink",
          description:
            "Target EVM L2 network to query live DEX prices from: 'ink' (57073), 'base' (8453), 'arbitrum' (42161), or 'optimism' (10). Defaults to 'ink'.",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "agentflow_quote_dex_swap",
    title: "Quote Multi-Chain DEX Swap Route",
    description:
      "Read-only multi-DEX swap aggregator quote across Ink (57073), Base (8453), Arbitrum One (42161), and OP Mainnet (10). Supports 1-click Native ETH and any ERC-20 symbol or 0x address, returning expected output amount, USD values, split DEX venues (Uniswap V4/V3, Aerodrome/Velodrome Slipstream, Curve, InkySwap), tiered AgentFlow fee (0.08% to 0.02%), and fee savings compared to MetaMask (0.875%).",
    annotations: {
      title: "Quote Multi-Chain DEX Swap Route",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      properties: {
        chain: {
          type: "string",
          enum: ["ink", "base", "arbitrum", "optimism"],
          default: "ink",
          description:
            "Target EVM L2 network for the swap route: 'ink' (57073), 'base' (8453), 'arbitrum' (42161), or 'optimism' (10). Defaults to 'ink'.",
        },
        tokenIn: {
          type: "string",
          description:
            "Input token symbol (e.g. 'ETH', 'USDC', 'USDT', 'WETH', 'kBTC', 'cbBTC', 'WBTC', 'AERO', 'ARB', 'OP') or any 0x-prefixed ERC-20 contract address on the selected chain.",
        },
        tokenOut: {
          type: "string",
          description:
            "Output token symbol (e.g. 'USDC', 'ETH', 'WETH', 'WBTC') or any 0x-prefixed ERC-20 contract address on the selected chain.",
        },
        amountIn: {
          type: "string",
          description:
            "Human-readable gross input amount as a decimal string (e.g. '100' for 100 USDC or '0.25' for 0.25 ETH).",
        },
        account: {
          type: "string",
          description:
            "Optional 0x-prefixed wallet or agent address used to look up volume-based fee tier discounts on Ink Mainnet (defaults to base 0.08% tier if omitted).",
        },
      },
      required: ["tokenIn", "tokenOut", "amountIn"],
      additionalProperties: false,
    },
  },
  {
    name: "agentflow_smart_swap",
    title: "Build or Execute Multi-Chain Smart Swap",
    description:
      "Builds ready-to-sign swap transaction calldata (dryRun=true, safe default, no private key needed) or broadcasts a live swap on-chain (dryRun=false, requires OPERATOR_PRIVATE_KEY or DEPLOYER_PRIVATE_KEY) across Ink (57073), Base (8453), Arbitrum One (42161), and OP Mainnet (10). Routes Native ETH or ERC-20 tokens via audited KyberSwap MetaAggregationRouterV2 with slippage protection and 0.08% to 0.02% volume-tiered fees.",
    annotations: {
      title: "Build or Execute Multi-Chain Smart Swap",
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      properties: {
        chain: {
          type: "string",
          enum: ["ink", "base", "arbitrum", "optimism"],
          default: "ink",
          description:
            "Target EVM L2 network: 'ink' (57073), 'base' (8453), 'arbitrum' (42161), or 'optimism' (10). Defaults to 'ink'.",
        },
        tokenIn: {
          type: "string",
          description:
            "Input token symbol (e.g. 'ETH', 'USDC', 'USDT', 'WETH', 'cbBTC', 'WBTC', 'AERO', 'ARB', 'OP') or 0x-prefixed ERC-20 address.",
        },
        tokenOut: {
          type: "string",
          description:
            "Output token symbol or 0x-prefixed ERC-20 address to receive.",
        },
        amountIn: {
          type: "string",
          description:
            "Human-readable gross input token amount as a decimal string (e.g. '100' or '0.1').",
        },
        sender: {
          type: "string",
          description:
            "Optional 0x-prefixed wallet address that will sign and submit the swap transaction. Defaults to the configured signer address (or a dry-run placeholder when dryRun=true).",
        },
        recipient: {
          type: "string",
          description:
            "Optional 0x-prefixed wallet address that will receive the output tokens. Defaults to sender.",
        },
        slippageBps: {
          type: "number",
          minimum: 1,
          maximum: 500,
          default: 50,
          description:
            "Maximum acceptable price slippage in basis points (1 bps = 0.01%; e.g. 50 = 0.50%). Allowed range: 1 to 500. Defaults to 50.",
        },
        dryRun: {
          type: "boolean",
          default: true,
          description:
            "When true (default), builds and returns unsigned router target, ETH value, ERC-20 approval target, and encoded calldata without broadcasting. Set false only to sign and broadcast on-chain.",
        },
      },
      required: ["tokenIn", "tokenOut", "amountIn"],
      additionalProperties: false,
    },
  },
  {
    name: "agentflow_distribute_revenue",
    title: "Sweep and Distribute Protocol Revenue",
    description:
      "On-chain write operation (requires OPERATOR_PRIVATE_KEY or DEPLOYER_PRIVATE_KEY). Sweeps any uncollected ERC-20 protocol fees from LiquidityGasExecutor and InkPaymasterAdapter into AgentFlowRevenueVault on Ink Mainnet and triggers the configured on-chain split distribution to protocol recipients.",
    annotations: {
      title: "Sweep and Distribute Protocol Revenue",
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      properties: {
        token: {
          type: "string",
          description:
            "Optional 0x-prefixed ERC-20 fee token contract address on Ink Mainnet to sweep and distribute. Defaults to Ink Mainnet USDC.e.",
        },
      },
      additionalProperties: false,
    },
  },
];

server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const name = request.params.name;
  const args: Record<string, any> = (request.params.arguments as Record<string, any>) || {};

  try {
    if (name === "agentflow_get_network_status") {
      const [blockNumber, feeData, tiers] = await Promise.all([
        provider.getBlockNumber(),
        provider.getFeeData(),
        new ethers.Contract(C.AgentFlowFeeTierManager, AGENTFLOW_ABIS.FEE_TIER_MANAGER, provider).getTiers(),
      ]);

      return okJson({
        network: manifest.network,
        chainId: manifest.chainId,
        rpcUrl: runtime.rpcUrl,
        explorerBase: manifest.explorerBase,
        blockNumber,
        gasPriceGwei: feeData.gasPrice ? ethers.formatUnits(feeData.gasPrice, "gwei") : null,
        writeEnabled: Boolean(signer),
        operatorAddress: signer ? signer.address : null,
        feeTiers: tiers.map((t: any, i: number) => ({
          tierIndex: i,
          minVolumeUsd: Number(ethers.formatUnits(t.minVolume, 6)),
          swapFeeBps: Number(t.swapFeeBps),
          vaultFeeBps: Number(t.vaultFeeBps),
          liquidityFeeBps: Number(t.liquidityFeeBps),
        })),
        contracts: C,
      });
    }

    if (name === "agentflow_get_account_info") {
      const account = requireAddress(args.account, "account");
      const tokenAddr = args.token ? requireAddress(args.token, "token") : DEFAULT_TOKEN;

      const tokenContract = new ethers.Contract(tokenAddr, AGENTFLOW_ABIS.ERC20, provider);
      const accountContract = new ethers.Contract(account, AGENTFLOW_ABIS.ACCOUNT, provider);
      const hookContract = new ethers.Contract(C.SpendingLimitHook, AGENTFLOW_ABIS.SPENDING_HOOK, provider);
      const tierContract = new ethers.Contract(
        C.AgentFlowFeeTierManager,
        AGENTFLOW_ABIS.FEE_TIER_MANAGER,
        provider
      );
      const helper7702 = new ethers.Contract(
        C.EIP7702DelegationHelper,
        AGENTFLOW_ABIS.EIP7702_HELPER,
        provider
      );

      const [
        ethBal,
        tokenBal,
        tokenSymbol,
        tokenDecimals,
        code,
        remainingLimit,
        limitState,
        whitelistOn,
        volume,
        tierResult,
        delegation7702,
      ] = await Promise.all([
        provider.getBalance(account),
        tokenContract.balanceOf(account),
        tokenContract.symbol().catch(() => "TOKEN"),
        tokenContract.decimals().catch(() => 6n),
        provider.getCode(account),
        hookContract.getRemainingAllowance(account, tokenAddr),
        hookContract.getTokenLimit(account, tokenAddr),
        hookContract.whitelistEnabled(account),
        tierContract.accountVolume(account),
        tierContract.getAccountTier(account),
        helper7702.getDelegatedImplementation(account),
      ]);

      let modules: Record<string, boolean> | null = null;
      if (code.length > 2) {
        const [ecdsa, sessions, liqExec, defiExec, hookInstalled] = await Promise.all([
          accountContract.isModuleInstalled(1, C.ECDSAValidator, "0x").catch(() => false),
          accountContract.isModuleInstalled(1, C.SmartSessionsValidator, "0x").catch(() => false),
          accountContract.isModuleInstalled(2, C.LiquidityGasExecutor, "0x").catch(() => false),
          accountContract.isModuleInstalled(2, C.AgentDeFiExecutor, "0x").catch(() => false),
          accountContract.isModuleInstalled(4, C.SpendingLimitHook, "0x").catch(() => false),
        ]);
        modules = {
          ECDSAValidator: ecdsa,
          SmartSessionsValidator: sessions,
          LiquidityGasExecutor: liqExec,
          AgentDeFiExecutor: defiExec,
          SpendingLimitHook: hookInstalled,
        };
      }

      const dec = Number(tokenDecimals);
      return okJson({
        account,
        explorerUrl: `${manifest.explorerBase}/address/${account}`,
        deployed: code.length > 2,
        ethBalance: ethers.formatEther(ethBal),
        token: {
          address: tokenAddr,
          symbol: tokenSymbol,
          decimals: dec,
          balance: ethers.formatUnits(tokenBal, dec),
        },
        spendingLimit: {
          enabled: limitState.enabled,
          whitelistEnabled: whitelistOn,
          periodLimit: ethers.formatUnits(limitState.limit, dec),
          spentInPeriod: ethers.formatUnits(limitState.spent, dec),
          remainingAllowance:
            remainingLimit === ethers.MaxUint256
              ? "UNLIMITED"
              : ethers.formatUnits(remainingLimit, dec),
          periodDurationSeconds: Number(limitState.periodDuration),
        },
        feeTier: {
          cumulativeVolumeUsd: ethers.formatUnits(volume, 6),
          tierIndex: Number(tierResult.tierIndex),
          swapFeeBps: Number(tierResult.tier.swapFeeBps),
          vaultFeeBps: Number(tierResult.tier.vaultFeeBps),
          liquidityFeeBps: Number(tierResult.tier.liquidityFeeBps),
        },
        eip7702: {
          isDelegated: delegation7702.isDelegated,
          implementation: delegation7702.implementation,
        },
        installedModules: modules,
      });
    }

    if (name === "agentflow_get_revenue_stats") {
      const tokenAddr = args.token ? requireAddress(args.token, "token") : DEFAULT_TOKEN;
      const tokenContract = new ethers.Contract(tokenAddr, AGENTFLOW_ABIS.ERC20, provider);
      const vault = new ethers.Contract(C.AgentFlowRevenueVault, AGENTFLOW_ABIS.REVENUE_VAULT, provider);
      const liqExec = new ethers.Contract(
        C.LiquidityGasExecutor,
        AGENTFLOW_ABIS.LIQUIDITY_EXECUTOR,
        provider
      );
      const paymaster = new ethers.Contract(C.InkPaymasterAdapter, AGENTFLOW_ABIS.PAYMASTER, provider);

      const [
        symbol,
        decimals,
        vaultPending,
        vaultTotal,
        vaultDistributed,
        liqPending,
        pmPendingToken,
        pmPendingEth,
        splits,
      ] = await Promise.all([
        tokenContract.symbol().catch(() => "TOKEN"),
        tokenContract.decimals().catch(() => 6n),
        vault.pendingBalance(tokenAddr),
        vault.totalRevenueByToken(tokenAddr),
        vault.totalDistributedByToken(tokenAddr),
        liqExec.accumulatedFees(tokenAddr),
        paymaster.accumulatedFees(tokenAddr),
        paymaster.accumulatedFees(ethers.ZeroAddress),
        vault.getSplits(),
      ]);

      const dec = Number(decimals);
      return okJson({
        network: manifest.network,
        token: { address: tokenAddr, symbol, decimals: dec },
        revenueVault: {
          address: C.AgentFlowRevenueVault,
          pendingDistributable: ethers.formatUnits(vaultPending, dec),
          lifetimeRecorded: ethers.formatUnits(vaultTotal, dec),
          lifetimeDistributed: ethers.formatUnits(vaultDistributed, dec),
          splits: splits.map((s: any) => ({
            recipient: s.recipient,
            shareBps: Number(s.shareBps),
            sharePercent: `${(Number(s.shareBps) / 100).toFixed(2)}%`,
          })),
        },
        moduleUncollectedFees: {
          liquidityGasExecutor: ethers.formatUnits(liqPending, dec),
          paymasterTokenFees: ethers.formatUnits(pmPendingToken, dec),
          paymasterSponsoredEthFees: ethers.formatEther(pmPendingEth),
        },
      });
    }

    if (name === "agentflow_quote_fee") {
      const account = requireAddress(args.account, "account");
      const actionType = String(args.actionType || "");
      if (!(actionType in ACTION_MAP)) {
        throw new Error("actionType must be 'swap', 'vault', or 'liquidity'");
      }
      const decimals = typeof args.decimals === "number" ? args.decimals : 6;
      const amount = String(args.amount);

      const tierContract = new ethers.Contract(
        C.AgentFlowFeeTierManager,
        AGENTFLOW_ABIS.FEE_TIER_MANAGER,
        provider
      );
      const bps = Number(await tierContract.getEffectiveFeeBps(account, ACTION_MAP[actionType]));
      const gross = ethers.parseUnits(amount, decimals);
      const fee = (gross * BigInt(bps)) / 10_000n;
      const net = gross - fee;

      return okJson({
        account,
        actionType,
        effectiveFeeBps: bps,
        effectiveFeePercent: `${(bps / 100).toFixed(2)}%`,
        grossAmount: ethers.formatUnits(gross, decimals),
        protocolFee: ethers.formatUnits(fee, decimals),
        netAmount: ethers.formatUnits(net, decimals),
      });
    }

    if (name === "agentflow_create_agent_account") {
      const w = requireSigner();
      const owner = args.ownerAddress ? requireAddress(args.ownerAddress, "ownerAddress") : w.address;
      const operator = args.operatorAddress
        ? requireAddress(args.operatorAddress, "operatorAddress")
        : w.address;
      const sessionKey = args.sessionKeyAddress
        ? requireAddress(args.sessionKeyAddress, "sessionKeyAddress")
        : ethers.Wallet.createRandom().address;
      const tokenAddr = args.token ? requireAddress(args.token, "token") : DEFAULT_TOKEN;
      const dailyLimitAmount = String(args.dailyLimitAmount || "10000");
      const whitelistEnabled = Boolean(args.whitelistEnabled);
      const whitelistedRecipients: string[] = Array.isArray(args.whitelistedRecipients)
        ? args.whitelistedRecipients.map((a: unknown, i: number) =>
            requireAddress(a, `whitelistedRecipients[${i}]`)
          )
        : [];
      const salt = ethers.id(String(args.saltLabel || `agentflow-mcp-${Date.now()}`));
      const sessionSalt = ethers.id(`session-${Date.now()}`);

      const latestBlock = await provider.getBlock("latest");
      const now = latestBlock!.timestamp;

      const coder = ethers.AbiCoder.defaultAbiCoder();
      const ecdsaInit = ethers.solidityPacked(["address"], [owner]);

      const sessionsInit = coder.encode(
        [
          "tuple(address sessionKey, bytes32 salt, uint64 maxTotalUses, uint48 validAfter, uint48 validUntil, tuple(address target, bytes4 selector, uint64 maxUses, uint256 valueLimit)[] actions)[]",
        ],
        [
          [
            {
              sessionKey,
              salt: sessionSalt,
              maxTotalUses: 50,
              validAfter: now,
              validUntil: now + 86_400,
              actions: [
                { target: tokenAddr, selector: "0xa9059cbb", maxUses: 40, valueLimit: 0n },
                { target: tokenAddr, selector: "0x095ea7b3", maxUses: 10, valueLimit: 0n },
              ],
            },
          ],
        ]
      );

      const liqExecInit = coder.encode(
        ["tuple(address operator, address superchainBridge, address paymaster, uint256 maxSingleBridgeAmount)"],
        [
          {
            operator,
            superchainBridge: manifest.canonicalSuperchainBridge,
            paymaster: DEFAULT_PAYMASTER,
            maxSingleBridgeAmount: ethers.parseUnits(dailyLimitAmount, 6),
          },
        ]
      );

      const defiExecInit = coder.encode(
        ["tuple(address operator, bool paused)"],
        [{ operator, paused: false }]
      );

      const hookInit = coder.encode(
        [
          "tuple(bool whitelistEnabled, address[] whitelistedTargets, address[] whitelistedRecipients, tuple(address token, uint256 limit, uint48 periodDuration)[] tokenLimits)",
        ],
        [
          {
            whitelistEnabled,
            whitelistedTargets: [tokenAddr, manifest.canonicalSuperchainBridge],
            whitelistedRecipients: [
              ...whitelistedRecipients,
              C.AgentFlowRevenueVault,
              C.LiquidityGasExecutor,
              DEFAULT_PAYMASTER,
            ],
            tokenLimits: [
              {
                token: tokenAddr,
                limit: ethers.parseUnits(dailyLimitAmount, 6),
                periodDuration: 86_400,
              },
            ],
          },
        ]
      );

      const factory = new ethers.Contract(C.AgentFlowAccountFactory, AGENTFLOW_ABIS.FACTORY, w);
      const predicted = await factory["getAddress(bytes32,address,bytes)"](
        salt,
        C.ECDSAValidator,
        ecdsaInit
      );

      const tx = await factory.createAccount(
        salt,
        C.ECDSAValidator,
        ecdsaInit,
        [
          { moduleTypeId: 1n, module: C.SmartSessionsValidator, initData: sessionsInit },
          { moduleTypeId: 2n, module: C.LiquidityGasExecutor, initData: liqExecInit },
          { moduleTypeId: 2n, module: C.AgentDeFiExecutor, initData: defiExecInit },
          { moduleTypeId: 4n, module: C.SpendingLimitHook, initData: hookInit },
        ],
        { gasLimit: 2_000_000 }
      );
      const rec = await tx.wait(2);

      return okJson({
        account: predicted,
        owner,
        operator,
        sessionKey,
        dailyLimit: `${dailyLimitAmount} units`,
        txHash: tx.hash,
        blockNumber: rec.blockNumber,
        accountExplorerUrl: `${manifest.explorerBase}/address/${predicted}`,
        txExplorerUrl: `${manifest.explorerBase}/tx/${tx.hash}`,
      });
    }

    if (name === "agentflow_rebalance_liquidity") {
      const w = requireSigner();
      const account = requireAddress(args.account, "account");
      const destination = requireAddress(args.destination, "destination");
      const tokenAddr = args.token ? requireAddress(args.token, "token") : DEFAULT_TOKEN;
      const decimals = typeof args.decimals === "number" ? args.decimals : 6;
      const amount = String(args.amount);

      const liqExec = new ethers.Contract(C.LiquidityGasExecutor, AGENTFLOW_ABIS.LIQUIDITY_EXECUTOR, w);
      const tx = await liqExec.rebalanceLiquidity(
        account,
        tokenAddr,
        destination,
        ethers.parseUnits(amount, decimals),
        { gasLimit: 500_000 }
      );
      const rec = await tx.wait(2);

      return okJson({
        status: "SUCCESS",
        account,
        token: tokenAddr,
        destination,
        grossAmount: amount,
        txHash: tx.hash,
        blockNumber: rec.blockNumber,
        txExplorerUrl: `${manifest.explorerBase}/tx/${tx.hash}`,
      });
    }

    if (name === "agentflow_execute_swap") {
      const w = requireSigner();
      const account = requireAddress(args.account, "account");
      const router = requireAddress(args.router, "router");
      if (!Array.isArray(args.path) || args.path.length < 2) {
        throw new Error("path must contain at least 2 token addresses");
      }
      const pathAddrs = args.path.map((a: unknown, i: number) => requireAddress(a, `path[${i}]`));
      const decimalsIn = typeof args.decimalsIn === "number" ? args.decimalsIn : 6;
      const decimalsOut = typeof args.decimalsOut === "number" ? args.decimalsOut : 18;
      const deadlineSec = typeof args.deadlineSecondsFromNow === "number" ? args.deadlineSecondsFromNow : 600;

      const defiExec = new ethers.Contract(C.AgentDeFiExecutor, AGENTFLOW_ABIS.DEFI_EXECUTOR, w);
      const latestBlock = await provider.getBlock("latest");
      const deadline = latestBlock!.timestamp + deadlineSec;

      const tx = await defiExec.executeSwap(
        account,
        router,
        pathAddrs,
        ethers.parseUnits(String(args.amountIn), decimalsIn),
        ethers.parseUnits(String(args.minAmountOut), decimalsOut),
        deadline,
        { gasLimit: 800_000 }
      );
      const rec = await tx.wait(2);

      return okJson({
        status: "SUCCESS",
        account,
        router,
        path: pathAddrs,
        amountIn: String(args.amountIn),
        txHash: tx.hash,
        blockNumber: rec.blockNumber,
        txExplorerUrl: `${manifest.explorerBase}/tx/${tx.hash}`,
      });
    }

    if (name === "agentflow_deposit_yield") {
      const w = requireSigner();
      const account = requireAddress(args.account, "account");
      const vault = requireAddress(args.vault, "vault");
      const asset = requireAddress(args.asset, "asset");
      const decimals = typeof args.decimals === "number" ? args.decimals : 6;

      const defiExec = new ethers.Contract(C.AgentDeFiExecutor, AGENTFLOW_ABIS.DEFI_EXECUTOR, w);
      const tx = await defiExec.depositToYieldVault(
        account,
        vault,
        asset,
        ethers.parseUnits(String(args.amount), decimals),
        { gasLimit: 700_000 }
      );
      const rec = await tx.wait(2);

      return okJson({
        status: "SUCCESS",
        account,
        vault,
        asset,
        grossAmount: String(args.amount),
        txHash: tx.hash,
        blockNumber: rec.blockNumber,
        txExplorerUrl: `${manifest.explorerBase}/tx/${tx.hash}`,
      });
    }

    if (name === "agentflow_bridge_superchain") {
      const w = requireSigner();
      const account = requireAddress(args.account, "account");
      const recipient = requireAddress(args.recipient, "recipient");
      const tokenAddr = args.token ? requireAddress(args.token, "token") : DEFAULT_TOKEN;
      const decimals = typeof args.decimals === "number" ? args.decimals : 6;
      const destinationChainId = Number(args.destinationChainId);

      const liqExec = new ethers.Contract(C.LiquidityGasExecutor, AGENTFLOW_ABIS.LIQUIDITY_EXECUTOR, w);
      const tx = await liqExec.bridgeSuperchainLiquidity(
        account,
        tokenAddr,
        recipient,
        ethers.parseUnits(String(args.amount), decimals),
        destinationChainId,
        { gasLimit: 600_000 }
      );
      const rec = await tx.wait(2);

      return okJson({
        status: "SUCCESS",
        account,
        token: tokenAddr,
        recipient,
        amount: String(args.amount),
        destinationChainId,
        txHash: tx.hash,
        blockNumber: rec.blockNumber,
        txExplorerUrl: `${manifest.explorerBase}/tx/${tx.hash}`,
      });
    }

    if (name === "agentflow_get_ink_prices") {
      const chainCfg = resolveChainConfig(args.chain);
      const usdcAddr = chainCfg.tokens.USDC.address;
      const wethAddr = chainCfg.tokens.WETH.address;
      const btcTok = chainCfg.tokens.KBTC || chainCfg.tokens.CBBTC || chainCfg.tokens.WBTC;
      const usdtTok = chainCfg.tokens.USDT0 || chainCfg.tokens.USDT;
      const queries = [
        { key: "ETH", inAddr: wethAddr, amtIn: "1000000000000000000", mult: 1, div: 1 },
        { key: btcTok.symbol, inAddr: btcTok.address, amtIn: "10000000", mult: 10, div: 1 },
        { key: usdtTok.symbol, inAddr: usdtTok.address, amtIn: "1000000000", mult: 1, div: 1000 },
      ];
      const rows = await Promise.all(
        queries.map(async (q) => {
          try {
            const r = await fetch(
              `https://aggregator-api.kyberswap.com/${chainCfg.kyberSlug}/api/v1/routes?tokenIn=${q.inAddr}&tokenOut=${usdcAddr}&amountIn=${q.amtIn}`,
              { headers: { "x-client-id": "agentflow-multichain" } }
            );
            const j: any = await r.json();
            const out = Number(j?.data?.routeSummary?.amountOut || 0) / 1e6;
            const price = (out * q.mult) / q.div;
            return [q.key, { priceUsdc: Number(price.toFixed(price >= 10 ? 2 : 4)) }];
          } catch {
            return [q.key, { priceUsdc: null }];
          }
        })
      );
      const prices: Record<string, any> = Object.fromEntries(rows);
      prices.USDC = { priceUsdc: 1.0 };
      return okJson({ chain: chainCfg.key, network: chainCfg.name, chainId: chainCfg.chainId, timestamp: new Date().toISOString(), prices });
    }

    if (name === "agentflow_quote_dex_swap") {
      const chainCfg = resolveChainConfig(args.chain);
      const tIn = await resolveTokenForChain(chainCfg, String(args.tokenIn));
      const tOut = await resolveTokenForChain(chainCfg, String(args.tokenOut));
      if (tIn.address.toLowerCase() === tOut.address.toLowerCase()) {
        throw new Error("tokenIn and tokenOut must be different tokens");
      }
      const amountInRaw = ethers.parseUnits(String(args.amountIn), tIn.decimals);
      let feeBps = 8;
      if (args.account && ethers.isAddress(args.account)) {
        const tierContract = new ethers.Contract(
          C.AgentFlowFeeTierManager,
          AGENTFLOW_ABIS.FEE_TIER_MANAGER,
          provider
        );
        feeBps = Number(await tierContract.getEffectiveFeeBps(args.account, 0).catch(() => 8n));
      }

      const data = await fetchKyberChainRoute(chainCfg, tIn.address, tOut.address, amountInRaw, feeBps);
      const rs = data.routeSummary;
      const outRaw = BigInt(rs.amountOut);
      const outFmt = ethers.formatUnits(outRaw, tOut.decimals);
      const inUsd = Number(rs.amountInUsd || 0);
      const outUsd = Number(rs.amountOutUsd || 0);
      const feeUsd = (inUsd * feeBps) / 10_000;
      const savingsUsd = Math.max(0, (inUsd * 87.5) / 10_000 - feeUsd);
      const dexRoutes = [...new Set((rs.route || []).flat().map((h: any) => h.exchange))];

      return okJson({
        chain: chainCfg.key,
        network: chainCfg.name,
        chainId: chainCfg.chainId,
        requiresApproval: !tIn.isNative,
        tokenIn: { ...tIn, amount: String(args.amountIn), usd: Number(inUsd.toFixed(4)) },
        tokenOut: { ...tOut, amount: outFmt, usd: Number(outUsd.toFixed(4)) },
        dexRoutes,
        routerAddress: data.routerAddress || KYBER_META_ROUTER_V2,
        agentflowFee: {
          feeBps,
          feePercent: `${(feeBps / 100).toFixed(2)}%`,
          feeUsd: Number(feeUsd.toFixed(6)),
          feeReceiver: chainCfg.feeReceiver,
          savingsVsMetaMaskUsd: Number(savingsUsd.toFixed(4)),
        },
      });
    }

    if (name === "agentflow_smart_swap") {
      const chainCfg = resolveChainConfig(args.chain);
      const dryRun = args.dryRun !== false;
      const senderAddr = args.sender
        ? requireAddress(args.sender, "sender")
        : signer
          ? signer.address
          : "0xD265F4825Ed20E4eEA24317a8Bc33075948E2698";
      const recipientAddr = args.recipient ? requireAddress(args.recipient, "recipient") : senderAddr;
      const slippageBps = Math.min(Math.max(Number(args.slippageBps || 50), 1), 500);

      const tIn = await resolveTokenForChain(chainCfg, String(args.tokenIn));
      const tOut = await resolveTokenForChain(chainCfg, String(args.tokenOut));
      const amountInRaw = ethers.parseUnits(String(args.amountIn), tIn.decimals);

      const tierContract = new ethers.Contract(
        C.AgentFlowFeeTierManager,
        AGENTFLOW_ABIS.FEE_TIER_MANAGER,
        provider
      );
      const feeBps = Number(await tierContract.getEffectiveFeeBps(senderAddr, 0).catch(() => 8n));
      const routeData = await fetchKyberChainRoute(chainCfg, tIn.address, tOut.address, amountInRaw, feeBps);

      const buildRes = await fetch(
        `https://aggregator-api.kyberswap.com/${chainCfg.kyberSlug}/api/v1/route/build`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-client-id": "agentflow-multichain" },
          body: JSON.stringify({
            routeSummary: routeData.routeSummary,
            sender: senderAddr,
            recipient: recipientAddr,
            slippageTolerance: slippageBps,
            enableGasEstimation: false,
          }),
        }
      );
      const buildJson: any = await buildRes.json();
      if (!buildRes.ok || !buildJson?.data?.data) {
        throw new Error(buildJson?.message || `Failed to build ${chainCfg.name} swap calldata`);
      }

      const router = buildJson.data.routerAddress || routeData.routerAddress || KYBER_META_ROUTER_V2;
      const txValue = tIn.isNative ? BigInt(buildJson.data.transactionValue || amountInRaw.toString()) : 0n;
      const ercIface = new ethers.Interface([
        "function approve(address spender, uint256 amount) returns (bool)",
        "function allowance(address owner, address spender) view returns (uint256)",
      ]);
      const expectedOutFmt = ethers.formatUnits(
        BigInt(buildJson.data.amountOut || routeData.routeSummary.amountOut),
        tOut.decimals
      );
      const dexRoutes = [...new Set((routeData.routeSummary.route || []).flat().map((h: any) => h.exchange))];

      if (dryRun) {
        const transactions = tIn.isNative
          ? [{ step: 1, action: "swap", to: router, value: txValue.toString(), data: buildJson.data.data }]
          : [
              {
                step: 1,
                action: "approve",
                to: tIn.address,
                value: "0",
                data: ercIface.encodeFunctionData("approve", [router, amountInRaw]),
              },
              { step: 2, action: "swap", to: router, value: "0", data: buildJson.data.data },
            ];
        return okJson({
          mode: "DRY_RUN",
          chain: chainCfg.key,
          network: chainCfg.name,
          chainId: chainCfg.chainId,
          requiresApproval: !tIn.isNative,
          sender: senderAddr,
          recipient: recipientAddr,
          slippageBps,
          tokenIn: { ...tIn, amount: String(args.amountIn) },
          tokenOut: { ...tOut, expectedAmount: expectedOutFmt, expectedUsd: Number(buildJson.data.amountOutUsd || 0) },
          dexRoutes,
          feeBps,
          feeReceiver: chainCfg.feeReceiver,
          transactions,
        });
      }

      const baseSigner = requireSigner();
      const execProvider = chainCfg.key === "ink" ? provider : new ethers.JsonRpcProvider(chainCfg.rpcUrl);
      const w = baseSigner.connect(execProvider);
      let approveTxHash: string | null = null;
      if (!tIn.isNative) {
        const ercContract = new ethers.Contract(
          tIn.address,
          [
            "function approve(address spender, uint256 amount) returns (bool)",
            "function allowance(address owner, address spender) view returns (uint256)",
          ],
          w
        );
        const currentAllowance: bigint = await ercContract.allowance(w.address, router);
        if (currentAllowance < amountInRaw) {
          const appTx = await ercContract.approve(router, amountInRaw);
          await appTx.wait(1);
          approveTxHash = appTx.hash;
        }
      }

      const swapTx = await w.sendTransaction({
        to: router,
        data: buildJson.data.data,
        value: txValue,
      });
      const receipt = await swapTx.wait(1);

      return okJson({
        mode: "EXECUTED",
        chain: chainCfg.key,
        network: chainCfg.name,
        chainId: chainCfg.chainId,
        sender: w.address,
        recipient: recipientAddr,
        tokenIn: { ...tIn, amount: String(args.amountIn) },
        tokenOut: { ...tOut, expectedAmount: expectedOutFmt },
        dexRoutes,
        feeBps,
        feeReceiver: chainCfg.feeReceiver,
        approveTxHash,
        swapTxHash: swapTx.hash,
        blockNumber: receipt?.blockNumber,
        txExplorerUrl: `${chainCfg.explorer}/tx/${swapTx.hash}`,
      });
    }

    if (name === "agentflow_distribute_revenue") {
      const w = requireSigner();
      const tokenAddr = args.token ? requireAddress(args.token, "token") : DEFAULT_TOKEN;
      const liqExec = new ethers.Contract(C.LiquidityGasExecutor, AGENTFLOW_ABIS.LIQUIDITY_EXECUTOR, w);
      const paymaster = new ethers.Contract(C.InkPaymasterAdapter, AGENTFLOW_ABIS.PAYMASTER, w);
      const vault = new ethers.Contract(C.AgentFlowRevenueVault, AGENTFLOW_ABIS.REVENUE_VAULT, w);

      const txs: string[] = [];
      if ((await liqExec.accumulatedFees(tokenAddr)) > 0n) {
        const tx = await liqExec.withdrawFees(tokenAddr, { gasLimit: 180_000 });
        await tx.wait(2);
        txs.push(`${manifest.explorerBase}/tx/${tx.hash}`);
      }
      if ((await paymaster.accumulatedFees(tokenAddr)) > 0n) {
        const tx = await paymaster.withdrawFees(tokenAddr, { gasLimit: 180_000 });
        await tx.wait(2);
        txs.push(`${manifest.explorerBase}/tx/${tx.hash}`);
      }

      const pending = await vault.pendingBalance(tokenAddr);
      if (pending === 0n) {
        return okJson({ status: "NO_PENDING_REVENUE", token: tokenAddr, txs });
      }

      const distTx = await vault.distribute(tokenAddr, { gasLimit: 250_000 });
      await distTx.wait(2);
      txs.push(`${manifest.explorerBase}/tx/${distTx.hash}`);

      return okJson({
        status: "DISTRIBUTED",
        token: tokenAddr,
        distributedAmountRaw: pending.toString(),
        txUrls: txs,
      });
    }

    return errJson(`Unknown tool: ${name}`);
  } catch (e: any) {
    return errJson(e?.message || String(e));
  }
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("AgentFlow MCP Server fatal error:", err);
  process.exit(1);
});
