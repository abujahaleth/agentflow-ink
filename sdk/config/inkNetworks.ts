export interface InkNetworkConfig {
  name: string;
  chainId: number;
  rpcUrls: {
    primary: string;
    fallback: string;
    ws: string;
  };
  explorerUrl: string;
  entryPointV07: string;
  entryPointV08: string;
  inkPublicPaymaster: string;
  simple7702Delegate: string;
  predeploys: {
    weth: string;
    l2ToL2CrossDomainMessenger: string;
    superchainTokenBridge: string;
  };
  gasTokens: {
    symbol: string;
    decimals: number;
    address?: string;
  }[];
}

export const INK_PREDEPLOYS = {
  WETH: "0x4200000000000000000000000000000000000006",
  L2_TO_L2_CROSS_DOMAIN_MESSENGER: "0x4200000000000000000000000000000000000023",
  SUPERCHAIN_TOKEN_BRIDGE: "0x4200000000000000000000000000000000000028",
} as const;

export const ERC20_SELECTORS = {
  TRANSFER: "0xa9059cbb",
  APPROVE: "0x095ea7b3",
  TRANSFER_FROM: "0x23b872dd",
} as const;

export const ERC7579_MODULE_TYPES = {
  VALIDATOR: 1n,
  EXECUTOR: 2n,
  FALLBACK: 3n,
  HOOK: 4n,
} as const;

export const ERC7579_MODES = {
  SINGLE_DEFAULT: "0x0000000000000000000000000000000000000000000000000000000000000000",
  BATCH_DEFAULT: "0x0100000000000000000000000000000000000000000000000000000000000000",
  SINGLE_TRY: "0x0001000000000000000000000000000000000000000000000000000000000000",
  BATCH_TRY: "0x0101000000000000000000000000000000000000000000000000000000000000",
  DELEGATECALL_DEFAULT: "0xff00000000000000000000000000000000000000000000000000000000000000",
} as const;

export const INK_MAINNET: InkNetworkConfig = {
  name: "Ink Mainnet",
  chainId: 57073,
  rpcUrls: {
    primary: "https://rpc-gel.inkonchain.com",
    fallback: "https://rpc-qnd.inkonchain.com",
    ws: "wss://rpc-gel.inkonchain.com",
  },
  explorerUrl: "https://explorer.inkonchain.com",
  entryPointV07: "0x0000000071727De22E5E9d8BAf0edAc6f37da032",
  entryPointV08: "0x4337084D9E255Ff0702461CF8895CE9E3b5Ff108",
  inkPublicPaymaster: "0xFd1Ee688E0aC5905c28a0b99316E451beEc650d0",
  simple7702Delegate: "0xe6Cae83BdE06E4c305530e199D7217f42808555B",
  predeploys: {
    weth: INK_PREDEPLOYS.WETH,
    l2ToL2CrossDomainMessenger: INK_PREDEPLOYS.L2_TO_L2_CROSS_DOMAIN_MESSENGER,
    superchainTokenBridge: INK_PREDEPLOYS.SUPERCHAIN_TOKEN_BRIDGE,
  },
  gasTokens: [
    { symbol: "USDC.e", decimals: 6, address: "0xF1815bd50389c46847f0Bda824eC8da914045D14" },
    { symbol: "USD₮0", decimals: 6 },
    { symbol: "USDG", decimals: 6 },
  ],
};

export const INK_SEPOLIA: InkNetworkConfig = {
  name: "Ink Sepolia",
  chainId: 763373,
  rpcUrls: {
    primary: "https://rpc-gel-sepolia.inkonchain.com",
    fallback: "https://rpc-qnd-sepolia.inkonchain.com",
    ws: "wss://rpc-gel-sepolia.inkonchain.com",
  },
  explorerUrl: "https://explorer-sepolia.inkonchain.com",
  entryPointV07: "0x0000000071727De22E5E9d8BAf0edAc6f37da032",
  entryPointV08: "0x4337084D9E255Ff0702461CF8895CE9E3b5Ff108",
  inkPublicPaymaster: "0xFd1Ee688E0aC5905c28a0b99316E451beEc650d0",
  simple7702Delegate: "0xe6Cae83BdE06E4c305530e199D7217f42808555B",
  predeploys: {
    weth: INK_PREDEPLOYS.WETH,
    l2ToL2CrossDomainMessenger: INK_PREDEPLOYS.L2_TO_L2_CROSS_DOMAIN_MESSENGER,
    superchainTokenBridge: INK_PREDEPLOYS.SUPERCHAIN_TOKEN_BRIDGE,
  },
  gasTokens: [
    { symbol: "USDC", decimals: 6 },
    { symbol: "afUSD", decimals: 6 },
  ],
};

export function getInkNetwork(chainId: number): InkNetworkConfig {
  if (chainId === INK_MAINNET.chainId) return INK_MAINNET;
  if (chainId === INK_SEPOLIA.chainId) return INK_SEPOLIA;
  throw new Error(`Unsupported Ink chainId: ${chainId}. Expected 57073 (Mainnet) or 763373 (Sepolia).`);
}
