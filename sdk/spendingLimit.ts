import { AbiCoder, ZeroAddress } from "ethers";

export interface TokenLimitInput {
  /** ERC-20 address, or `ZeroAddress` (0x000...000) for native ETH */
  token: string;
  /** Maximum spendable amount per period (in smallest token units) */
  limit: bigint;
  /** Period window duration in seconds (e.g., 86400 for 24h) */
  periodDuration: number;
}

export interface SpendingLimitHookInitInput {
  whitelistEnabled: boolean;
  whitelistedTargets: string[];
  whitelistedRecipients: string[];
  tokenLimits: TokenLimitInput[];
}

export const NATIVE_ETH_TOKEN = ZeroAddress;

/**
 * Encodes `SpendingLimitHook.InitConfig` for `installModule(MODULE_TYPE_HOOK, hook, initData)`.
 */
export function encodeSpendingLimitInitData(config: SpendingLimitHookInitInput): string {
  const coder = AbiCoder.defaultAbiCoder();
  return coder.encode(
    [
      "tuple(bool whitelistEnabled, address[] whitelistedTargets, address[] whitelistedRecipients, tuple(address token, uint256 limit, uint48 periodDuration)[] tokenLimits)",
    ],
    [config]
  );
}
