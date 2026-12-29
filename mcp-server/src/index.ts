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
    description:
      "Returns live Ink L2 network status (block, gas price), 3-tier volume fee schedule, and all 13 verified AgentFlow contract addresses.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "agentflow_get_account_info",
    description:
      "Inspects an ERC-7579 AgentFlow smart account on Ink L2: ETH/token balance, installed modules, remaining daily spending limit, volume-based fee tier, and EIP-7702 delegation status.",
    inputSchema: {
      type: "object",
      properties: {
        account: { type: "string", description: "ERC-7579 AgentFlow account address (0x...)" },
        token: { type: "string", description: "Optional ERC-20 token address (defaults to Ink Mainnet USDC.e)" },
      },
      required: ["account"],
    },
  },
  {
    name: "agentflow_get_revenue_stats",
    description:
      "Reads live protocol revenue accumulated and distributed across AgentFlowRevenueVault, LiquidityGasExecutor, and InkPaymasterAdapter.",
    inputSchema: {
      type: "object",
      properties: {
        token: { type: "string", description: "Optional ERC-20 revenue token address (defaults to Ink Mainnet USDC.e)" },
      },
    },
  },
  {
    name: "agentflow_quote_fee",
    description:
      "Quotes the exact on-chain discounted protocol fee and net amount for an autonomous agent account.",
    inputSchema: {
      type: "object",
      properties: {
        account: { type: "string", description: "Agent account address (0x...)" },
        actionType: { type: "string", enum: ["swap", "vault", "liquidity"] },
        amount: { type: "string", description: "Human-readable token amount, e.g. '1000'" },
        decimals: { type: "number", description: "Token decimals (default 6)" },
      },
      required: ["account", "actionType", "amount"],
    },
  },
  {
    name: "agentflow_create_agent_account",
    description:
      "Deploys a new ERC-7579 AgentFlow smart account on Ink L2 with ECDSAValidator, SmartSessions, LiquidityGasExecutor, AgentDeFiExecutor, and SpendingLimitHook.",
    inputSchema: {
      type: "object",
      properties: {
        ownerAddress: { type: "string" },
        operatorAddress: { type: "string" },
        sessionKeyAddress: { type: "string" },
        dailyLimitAmount: { type: "string", description: "Daily spending cap (default '10000')" },
        token: { type: "string" },
        whitelistEnabled: { type: "boolean" },
        whitelistedRecipients: { type: "array", items: { type: "string" } },
        saltLabel: { type: "string" },
      },
    },
  },
  {
    name: "agentflow_rebalance_liquidity",
    description:
      "Executes an autonomous ERC-20 liquidity transfer via LiquidityGasExecutor with automatic volume-tiered fee deduction and SpendingLimitHook enforcement.",
    inputSchema: {
      type: "object",
      properties: {
        account: { type: "string" },
        destination: { type: "string" },
        amount: { type: "string" },
        token: { type: "string" },
        decimals: { type: "number" },
      },
      required: ["account", "destination", "amount"],
    },
  },
  {
    name: "agentflow_execute_swap",
    description:
      "Executes a slippage-protected DEX swap via AgentDeFiExecutor with automatic volume-tiered fee streaming into AgentFlowRevenueVault.",
    inputSchema: {
      type: "object",
      properties: {
        account: { type: "string" },
        router: { type: "string" },
        path: { type: "array", items: { type: "string" } },
        amountIn: { type: "string" },
        minAmountOut: { type: "string" },
        decimalsIn: { type: "number" },
        decimalsOut: { type: "number" },
        deadlineSecondsFromNow: { type: "number" },
      },
      required: ["account", "router", "path", "amountIn", "minAmountOut"],
    },
  },
  {
    name: "agentflow_deposit_yield",
    description:
      "Deposits idle agent liquidity into an ERC-4626 yield vault via AgentDeFiExecutor with automatic tiered protocol fee.",
    inputSchema: {
      type: "object",
      properties: {
        account: { type: "string" },
        vault: { type: "string" },
        asset: { type: "string" },
        amount: { type: "string" },
        decimals: { type: "number" },
      },
      required: ["account", "vault", "asset", "amount"],
    },
  },
  {
    name: "agentflow_bridge_superchain",
    description:
      "Bridges SuperchainERC20 (ERC-7802) liquidity from Ink L2 to another OP Stack Superchain network via SuperchainTokenBridge (0x4200...0028).",
    inputSchema: {
      type: "object",
      properties: {
        account: { type: "string" },
        recipient: { type: "string" },
        amount: { type: "string" },
        destinationChainId: { type: "number" },
        token: { type: "string" },
        decimals: { type: "number" },
      },
      required: ["account", "recipient", "amount", "destinationChainId"],
    },
  },
  {
    name: "agentflow_get_ink_prices",
    description:
      "Fetches live executable token prices in USD from real multi-DEX liquidity on Ink, Base, Arbitrum, or Optimism (defaults to 'ink').",
    inputSchema: {
      type: "object",
      properties: {
        chain: { type: "string", enum: ["ink", "base", "arbitrum", "optimism"], description: "Target chain (default: 'ink')" },
      },
    },
  },
  {
    name: "agentflow_quote_dex_swap",
    description:
      "Fetches a live multi-DEX aggregated swap quote across Ink (57073), Base (8453), Arbitrum (42161), or Optimism (10) with 1-click Native ETH & ERC-20 support, DEX routes, tiered AgentFlow protocol fee (0.08% -> 0.02%), and savings vs MetaMask.",
    inputSchema: {
      type: "object",
      properties: {
        chain: { type: "string", enum: ["ink", "base", "arbitrum", "optimism"], description: "Target chain (default: 'ink')" },
        tokenIn: { type: "string", description: "Input token symbol (ETH, USDC, USDT, WETH, kBTC, cbBTC, WBTC, AERO, ARB, OP) or 0x address" },
        tokenOut: { type: "string", description: "Output token symbol or 0x ERC-20 address" },
        amountIn: { type: "string", description: "Human-readable input amount (e.g. '100' or '0.25')" },
        account: { type: "string", description: "Optional 0x wallet/agent address for volume fee tier" },
      },
      required: ["tokenIn", "tokenOut", "amountIn"],
    },
  },
  {
    name: "agentflow_smart_swap",
    description:
      "Builds (dryRun=true default) or executes (dryRun=false) a live 1-click Native ETH or ERC-20 multi-DEX swap on Ink, Base, Arbitrum, or Optimism via audited KyberSwap MetaAggregationRouterV2 with automatic AgentFlow tiered fee routing.",
    inputSchema: {
      type: "object",
      properties: {
        chain: { type: "string", enum: ["ink", "base", "arbitrum", "optimism"], description: "Target chain (default: 'ink')" },
        tokenIn: { type: "string", description: "Input symbol or 0x address" },
        tokenOut: { type: "string", description: "Output symbol or 0x address" },
        amountIn: { type: "string", description: "Human-readable gross input amount" },
        sender: { type: "string", description: "Optional 0x sender address (defaults to configured signer)" },
        recipient: { type: "string", description: "Optional 0x recipient address (defaults to sender)" },
        slippageBps: { type: "number", description: "Slippage tolerance in bps (default 50 = 0.50%, max 500)" },
        dryRun: { type: "boolean", description: "If true (default), builds & returns tx payload without broadcasting" },
      },
      required: ["tokenIn", "tokenOut", "amountIn"],
    },
  },
  {
    name: "agentflow_distribute_revenue",
    description:
      "Sweeps uncollected fees from LiquidityGasExecutor and InkPaymasterAdapter into AgentFlowRevenueVault and executes the configured on-chain split distribution.",
    inputSchema: {
      type: "object",
      properties: {
        token: { type: "string" },
      },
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
