export const AGENTFLOW_ABIS = {
  ERC20: [
    "function name() view returns (string)",
    "function symbol() view returns (string)",
    "function decimals() view returns (uint8)",
    "function balanceOf(address) view returns (uint256)",
    "function allowance(address,address) view returns (uint256)",
  ],
  ACCOUNT: [
    "function accountId() view returns (string)",
    "function isAccountInitialized() view returns (bool)",
    "function getDefaultValidator() view returns (address)",
    "function getGlobalHook() view returns (address)",
    "function isModuleInstalled(uint256,address,bytes) view returns (bool)",
  ],
  FACTORY: [
    "function getAddress(bytes32,address,bytes) view returns (address)",
    "function createAccount(bytes32,address,bytes,tuple(uint256 moduleTypeId,address module,bytes initData)[]) returns (address)",
  ],
  SPENDING_HOOK: [
    "function whitelistEnabled(address) view returns (bool)",
    "function getRemainingAllowance(address,address) view returns (uint256)",
    "function getTokenLimit(address,address) view returns (tuple(uint256 limit,uint256 spent,uint48 periodDuration,uint48 periodStart,bool enabled))",
  ],
  FEE_TIER_MANAGER: [
    "function accountVolume(address) view returns (uint256)",
    "function getEffectiveFeeBps(address,uint8) view returns (uint16)",
    "function getAccountTier(address) view returns (uint256 tierIndex, tuple(uint256 minVolume,uint16 swapFeeBps,uint16 vaultFeeBps,uint16 liquidityFeeBps) tier)",
    "function getTiers() view returns (tuple(uint256 minVolume,uint16 swapFeeBps,uint16 vaultFeeBps,uint16 liquidityFeeBps)[])",
  ],
  REVENUE_VAULT: [
    "function pendingBalance(address) view returns (uint256)",
    "function totalRevenueByToken(address) view returns (uint256)",
    "function totalDistributedByToken(address) view returns (uint256)",
    "function revenueBySource(address,address) view returns (uint256)",
    "function getSplits() view returns (tuple(address recipient,uint16 shareBps)[])",
    "function distribute(address) returns (uint256)",
  ],
  LIQUIDITY_EXECUTOR: [
    "function accumulatedFees(address) view returns (uint256)",
    "function getEffectiveFeeBps(address) view returns (uint16)",
    "function rebalanceLiquidity(address,address,address,uint256)",
    "function bridgeSuperchainLiquidity(address,address,address,uint256,uint256) returns (bytes32)",
    "function approvePaymasterGasToken(address,address,uint256)",
    "function withdrawFees(address)",
  ],
  DEFI_EXECUTOR: [
    "function getEffectiveSwapFeeBps(address) view returns (uint16)",
    "function getEffectiveVaultFeeBps(address) view returns (uint16)",
    "function getAccountConfig(address) view returns (tuple(address operator,bool paused))",
    "function executeSwap(address,address,address[],uint256,uint256,uint256) returns (uint256)",
    "function depositToYieldVault(address,address,address,uint256) returns (uint256)",
    "function withdrawFromYieldVault(address,address,uint256) returns (uint256)",
  ],
  PAYMASTER: [
    "function accumulatedFees(address) view returns (uint256)",
    "function feeBps() view returns (uint16)",
    "function maxSponsoredGasWei() view returns (uint256)",
    "function getDeposit() view returns (uint256)",
    "function withdrawFees(address)",
  ],
  EIP7702_HELPER: [
    "function getDelegatedImplementation(address) view returns (bool isDelegated, address implementation)",
  ],
  FALLBACK: [
    "function getAgentProfile() view returns (string profileUri, address originalCaller)",
  ],
} as const;
