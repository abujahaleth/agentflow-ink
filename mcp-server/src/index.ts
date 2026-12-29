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
  { name: "agentflow-ink-mcp", version: "1.0.0" },
  { capabilities: { tools: {} } }
);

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
