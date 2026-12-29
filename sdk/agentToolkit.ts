export const FEE_ACTION_TYPES = {
  SWAP: 0,
  VAULT: 1,
  LIQUIDITY: 2,
} as const;

export interface FeeTierSpec {
  name: string;
  minVolumeUsd: number;
  swapFeeBps: number;
  vaultFeeBps: number;
  liquidityFeeBps: number;
}

/**
 * Default low-margin, bot-magnet ("sürümden kazanma") AgentFlow fee tiers on Ink L2.
 */
export const DEFAULT_AGENTFLOW_FEE_TIERS: FeeTierSpec[] = [
  {
    name: "Standard Bot",
    minVolumeUsd: 0,
    swapFeeBps: 8,       // 0.08%
    vaultFeeBps: 5,      // 0.05%
    liquidityFeeBps: 5,  // 0.05%
  },
  {
    name: "Pro Bot",
    minVolumeUsd: 50_000,
    swapFeeBps: 5,       // 0.05%
    vaultFeeBps: 3,      // 0.03%
    liquidityFeeBps: 3,  // 0.03%
  },
  {
    name: "Whale / Institutional Bot",
    minVolumeUsd: 500_000,
    swapFeeBps: 2,       // 0.02%
    vaultFeeBps: 1,      // 0.01%
    liquidityFeeBps: 1,  // 0.01%
  },
];

/**
 * Computes which fee tier an autonomous agent qualifies for given its cumulative 6-decimal volume.
 */
export function resolveFeeTier(cumulativeVolume6Dec: bigint): {
  tierIndex: number;
  tier: FeeTierSpec;
} {
  let matchedIndex = 0;
  for (let i = DEFAULT_AGENTFLOW_FEE_TIERS.length - 1; i >= 0; i--) {
    const threshold = BigInt(DEFAULT_AGENTFLOW_FEE_TIERS[i].minVolumeUsd) * 1_000_000n;
    if (cumulativeVolume6Dec >= threshold) {
      matchedIndex = i;
      break;
    }
  }
  return {
    tierIndex: matchedIndex,
    tier: DEFAULT_AGENTFLOW_FEE_TIERS[matchedIndex],
  };
}

/**
 * Standard tool schemas compatible with Gemini Function Calling, OpenAI Tools, and MCP servers
 * so external AI agents can plug into AgentFlow smart accounts in minutes.
 */
export const AGENTFLOW_TOOL_SCHEMAS = [
  {
    name: "agentflow_execute_swap",
    description:
      "Executes a slippage-protected ERC-20 DEX swap on Ink L2 via AgentDeFiExecutor with automatic volume-tiered fee discount (0.08% -> 0.05% -> 0.02%) and SpendingLimitHook protection.",
    parameters: {
      type: "object",
      properties: {
        account: { type: "string", description: "ERC-7579 AgentFlow smart account address" },
        router: { type: "string", description: "DEX router contract address on Ink L2" },
        tokenIn: { type: "string", description: "Input ERC-20 token address" },
        tokenOut: { type: "string", description: "Output ERC-20 token address" },
        amountIn: { type: "string", description: "Gross input amount in smallest token units" },
        minAmountOut: { type: "string", description: "Minimum acceptable output amount (slippage guard)" },
        deadline: { type: "number", description: "Unix timestamp deadline" },
      },
      required: ["account", "router", "tokenIn", "tokenOut", "amountIn", "minAmountOut", "deadline"],
    },
  },
  {
    name: "agentflow_deposit_yield",
    description:
      "Deploys idle agent liquidity into an ERC-4626 yield vault on Ink L2 with automatic tiered fee (0.05% -> 0.03% -> 0.01%).",
    parameters: {
      type: "object",
      properties: {
        account: { type: "string", description: "ERC-7579 AgentFlow smart account address" },
        vault: { type: "string", description: "ERC-4626 yield vault address" },
        asset: { type: "string", description: "Underlying ERC-20 asset address" },
        amount: { type: "string", description: "Deposit amount in smallest token units" },
      },
      required: ["account", "vault", "asset", "amount"],
    },
  },
  {
    name: "agentflow_bridge_superchain",
    description:
      "Bridges SuperchainERC20 (ERC-7802) liquidity from Ink L2 to another OP Stack Superchain network via SuperchainTokenBridge (0x4200...0028).",
    parameters: {
      type: "object",
      properties: {
        account: { type: "string", description: "ERC-7579 AgentFlow smart account address" },
        token: { type: "string", description: "SuperchainERC20 token address" },
        recipient: { type: "string", description: "Destination recipient address" },
        amount: { type: "string", description: "Amount to bridge in smallest token units" },
        destinationChainId: { type: "number", description: "Target OP Stack chain ID (e.g., 10, 8453, 57073)" },
      },
      required: ["account", "token", "recipient", "amount", "destinationChainId"],
    },
  },
  {
    name: "agentflow_get_fee_tier",
    description:
      "Reads an agent account's cumulative volume and active discounted fee tier (Standard / Pro / Whale) from AgentFlowFeeTierManager.",
    parameters: {
      type: "object",
      properties: {
        account: { type: "string", description: "ERC-7579 AgentFlow smart account address" },
      },
      required: ["account"],
    },
  },
  {
    name: "agentflow_get_remaining_limit",
    description:
      "Checks the agent account's remaining spending allowance for a token in the current period on SpendingLimitHook.",
    parameters: {
      type: "object",
      properties: {
        account: { type: "string", description: "ERC-7579 AgentFlow smart account address" },
        token: { type: "string", description: "ERC-20 token address or 0x000...000 for native ETH" },
      },
      required: ["account", "token"],
    },
  },
] as const;
