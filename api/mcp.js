// Zero-dependency MCP Streamable-HTTP (JSON-RPC 2.0) Remote Server on Vercel for AgentFlow (v1.3.0)
// Multi-Chain Live DEX Aggregation across Ink (57073), Base (8453), Arbitrum (42161), and Optimism (10)
// with 1-Click Native ETH + ERC-20 swaps, live prices, and ERC-7579 modular smart accounts on Ink Mainnet.

const PROTOCOL_TREASURY = "0x137D04E3e3C4AbBf3c2680744a9b5Cec327031d8";
const KYBER_META_ROUTER_V2 = "0x6131B5fae19EA4f9D964eAc0408E4408b66337b5";
const NATIVE_ETH_SENTINEL = "0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE";

const CONTRACTS = {
  AgentFlowRevenueVault: "0xea81648C5f87eca9e038779fcdB7633bBDb9bbE8",
  AgentFlowFeeTierManager: "0xf45EE71D7d2E7C863CEC172C77c4531a0Da0D11C",
  AgentFlowAccountImplementation: "0xC2d3b29FF99FA6Ee401086F1e31574fB075AF918",
  AgentFlowAccountFactory: "0x15a4493Df8F7b815F118Fe381f5Ba4c3D2f9Fa82",
  ECDSAValidator: "0xAEFA8A8722616C6d5Cdd8725C42CFF56AFD6b422",
  SmartSessionsValidator: "0x0628FC492FAf3C0d2bc87fe31AB7De111a9c2986",
  LiquidityGasExecutor: "0xAed71323A6684880834C4c08C2C4349F59c5ca77",
  AgentDeFiExecutor: "0x995139624a1AA422E15Fcd6b500662F721F45140",
  AgentCallbackFallback: "0xE6ACcc82503047Bfd0D01bafBA05269B54b2e893",
  SpendingLimitHook: "0xc06AcC7ECA369cA0Fb0aeCe84386d260EE9394aA",
  InkPaymasterAdapter: "0x49054b529e76a44Aab4ea192F7166E18709E8065",
  EIP7702DelegationHelper: "0xF48AA7FeD47B595a8799E4fA9b00c32ac98d2559",
  AgentFlowSuperchainERC20: "0xb1568Fc49ad00f1e44EFB1De654f658A9b29e953",
  GenesisAgentAccount: "0xD265F4825Ed20E4eEA24317a8Bc33075948E2698",
  InkPublicPaymaster: "0xFd1Ee688E0aC5905c28a0b99316E451beEc650d0",
  SuperchainTokenBridge: "0x4200000000000000000000000000000000000028",
  KyberMetaRouterV2: KYBER_META_ROUTER_V2,
  ProtocolTreasury: PROTOCOL_TREASURY,
};

const CHAINS = {
  ink: {
    key: "ink",
    name: "Ink Mainnet",
    chainId: 57073,
    kyberSlug: "ink",
    explorer: "https://explorer.inkonchain.com",
    rpcUrls: ["https://rpc-gel.inkonchain.com", "https://rpc-qnd.inkonchain.com"],
    feeReceiver: CONTRACTS.AgentFlowRevenueVault,
    feeReceiverLabel: "AgentFlowRevenueVault",
    tokens: {
      ETH: { symbol: "ETH", address: NATIVE_ETH_SENTINEL, decimals: 18, name: "Ether (Native)", isNative: true },
      USDC: { symbol: "USDC", address: "0x2D270e6886d130D724215A266106e6832161EAEd", decimals: 6, name: "USD Coin (Native)" },
      "USDC.E": { symbol: "USDC.e", address: "0xF1815bd50389c46847f0Bda824eC8da914045D14", decimals: 6, name: "Bridged USDC.e" },
      USDC_E: { symbol: "USDC.e", address: "0xF1815bd50389c46847f0Bda824eC8da914045D14", decimals: 6, name: "Bridged USDC.e" },
      USDT0: { symbol: "USD₮0", address: "0x0200C29006150606B650577BBE7B6248F58470c1", decimals: 6, name: "Tether USD₮0" },
      USDT: { symbol: "USD₮0", address: "0x0200C29006150606B650577BBE7B6248F58470c1", decimals: 6, name: "Tether USD₮0" },
      USDG: { symbol: "USDG", address: "0xe343167631d89B6Ffc58B88d6b7fB0228795491D", decimals: 6, name: "Global Dollar (USDG)" },
      WETH: { symbol: "WETH", address: "0x4200000000000000000000000000000000000006", decimals: 18, name: "Wrapped Ether" },
      KBTC: { symbol: "kBTC", address: "0x73E0C0d45E048D25Fc26Fa3159b0aA04BfA4Db98", decimals: 8, name: "Kraken Wrapped BTC" },
      BTC: { symbol: "kBTC", address: "0x73E0C0d45E048D25Fc26Fa3159b0aA04BfA4Db98", decimals: 8, name: "Kraken Wrapped BTC" },
    },
    priceQueries: [
      { key: "ETH", inAddr: "0x4200000000000000000000000000000000000006", outAddr: "0x2D270e6886d130D724215A266106e6832161EAEd", amtIn: "1000000000000000000", decOut: 6 },
      { key: "kBTC", inAddr: "0x73E0C0d45E048D25Fc26Fa3159b0aA04BfA4Db98", outAddr: "0x2D270e6886d130D724215A266106e6832161EAEd", amtIn: "10000000", decOut: 6, mult: 10 },
      { key: "USDT0", inAddr: "0x0200C29006150606B650577BBE7B6248F58470c1", outAddr: "0x2D270e6886d130D724215A266106e6832161EAEd", amtIn: "1000000000", decOut: 6, div: 1000 },
      { key: "USDC.e", inAddr: "0xF1815bd50389c46847f0Bda824eC8da914045D14", outAddr: "0x2D270e6886d130D724215A266106e6832161EAEd", amtIn: "1000000000", decOut: 6, div: 1000 },
      { key: "USDG", inAddr: "0xe343167631d89B6Ffc58B88d6b7fB0228795491D", outAddr: "0x2D270e6886d130D724215A266106e6832161EAEd", amtIn: "1000000000", decOut: 6, div: 1000 },
    ],
  },
  base: {
    key: "base",
    name: "Base",
    chainId: 8453,
    kyberSlug: "base",
    explorer: "https://basescan.org",
    rpcUrls: ["https://mainnet.base.org", "https://base.llamarpc.com"],
    feeReceiver: PROTOCOL_TREASURY,
    feeReceiverLabel: "AgentFlow Protocol Treasury",
    tokens: {
      ETH: { symbol: "ETH", address: NATIVE_ETH_SENTINEL, decimals: 18, name: "Ether (Native)", isNative: true },
      USDC: { symbol: "USDC", address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", decimals: 6, name: "USD Coin (Native)" },
      USDT: { symbol: "USDT", address: "0xfde4C96c8593536E31F229EA8f37b2ADa2699bb2", decimals: 6, name: "Bridged Tether USD" },
      WETH: { symbol: "WETH", address: "0x4200000000000000000000000000000000000006", decimals: 18, name: "Wrapped Ether" },
      CBBTC: { symbol: "cbBTC", address: "0xcbB7C0000aB88B473b1f5aFd9ef808440eed33Bf", decimals: 8, name: "Coinbase Wrapped BTC" },
      BTC: { symbol: "cbBTC", address: "0xcbB7C0000aB88B473b1f5aFd9ef808440eed33Bf", decimals: 8, name: "Coinbase Wrapped BTC" },
      AERO: { symbol: "AERO", address: "0x940181a94A35A4569E4529A3CDfB74e38FD98631", decimals: 18, name: "Aerodrome Finance" },
    },
    priceQueries: [
      { key: "ETH", inAddr: "0x4200000000000000000000000000000000000006", outAddr: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", amtIn: "1000000000000000000", decOut: 6 },
      { key: "cbBTC", inAddr: "0xcbB7C0000aB88B473b1f5aFd9ef808440eed33Bf", outAddr: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", amtIn: "10000000", decOut: 6, mult: 10 },
      { key: "AERO", inAddr: "0x940181a94A35A4569E4529A3CDfB74e38FD98631", outAddr: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", amtIn: "100000000000000000000", decOut: 6, div: 100 },
      { key: "USDT", inAddr: "0xfde4C96c8593536E31F229EA8f37b2ADa2699bb2", outAddr: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", amtIn: "1000000000", decOut: 6, div: 1000 },
    ],
  },
  arbitrum: {
    key: "arbitrum",
    name: "Arbitrum One",
    chainId: 42161,
    kyberSlug: "arbitrum",
    explorer: "https://arbiscan.io",
    rpcUrls: ["https://arb1.arbitrum.io/rpc", "https://arbitrum.llamarpc.com"],
    feeReceiver: PROTOCOL_TREASURY,
    feeReceiverLabel: "AgentFlow Protocol Treasury",
    tokens: {
      ETH: { symbol: "ETH", address: NATIVE_ETH_SENTINEL, decimals: 18, name: "Ether (Native)", isNative: true },
      USDC: { symbol: "USDC", address: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831", decimals: 6, name: "USD Coin (Native)" },
      USDT: { symbol: "USDT", address: "0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9", decimals: 6, name: "Tether USD" },
      WETH: { symbol: "WETH", address: "0x82aF49447D8a07e3bd95BD0d56f35241523fBab1", decimals: 18, name: "Wrapped Ether" },
      WBTC: { symbol: "WBTC", address: "0x2f2a2543B76A4166549F7aaB2e75Bef0aefC5B0f", decimals: 8, name: "Wrapped BTC" },
      BTC: { symbol: "WBTC", address: "0x2f2a2543B76A4166549F7aaB2e75Bef0aefC5B0f", decimals: 8, name: "Wrapped BTC" },
      ARB: { symbol: "ARB", address: "0x912CE59144191C1204E64559FE8253a0e49E6548", decimals: 18, name: "Arbitrum" },
    },
    priceQueries: [
      { key: "ETH", inAddr: "0x82aF49447D8a07e3bd95BD0d56f35241523fBab1", outAddr: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831", amtIn: "1000000000000000000", decOut: 6 },
      { key: "WBTC", inAddr: "0x2f2a2543B76A4166549F7aaB2e75Bef0aefC5B0f", outAddr: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831", amtIn: "10000000", decOut: 6, mult: 10 },
      { key: "ARB", inAddr: "0x912CE59144191C1204E64559FE8253a0e49E6548", outAddr: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831", amtIn: "100000000000000000000", decOut: 6, div: 100 },
      { key: "USDT", inAddr: "0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9", outAddr: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831", amtIn: "1000000000", decOut: 6, div: 1000 },
    ],
  },
  optimism: {
    key: "optimism",
    name: "OP Mainnet",
    chainId: 10,
    kyberSlug: "optimism",
    explorer: "https://optimistic.etherscan.io",
    rpcUrls: ["https://mainnet.optimism.io", "https://optimism.llamarpc.com"],
    feeReceiver: PROTOCOL_TREASURY,
    feeReceiverLabel: "AgentFlow Protocol Treasury",
    tokens: {
      ETH: { symbol: "ETH", address: NATIVE_ETH_SENTINEL, decimals: 18, name: "Ether (Native)", isNative: true },
      USDC: { symbol: "USDC", address: "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85", decimals: 6, name: "USD Coin (Native)" },
      USDT: { symbol: "USDT", address: "0x94b008aA00579c1307B0EF2c499aD98a8ce58e58", decimals: 6, name: "Tether USD" },
      WETH: { symbol: "WETH", address: "0x4200000000000000000000000000000000000006", decimals: 18, name: "Wrapped Ether" },
      WBTC: { symbol: "WBTC", address: "0x68f180fcCe6836688e9084f035309E29Bf0A2095", decimals: 8, name: "Wrapped BTC" },
      BTC: { symbol: "WBTC", address: "0x68f180fcCe6836688e9084f035309E29Bf0A2095", decimals: 8, name: "Wrapped BTC" },
      OP: { symbol: "OP", address: "0x4200000000000000000000000000000000000042", decimals: 18, name: "Optimism" },
    },
    priceQueries: [
      { key: "ETH", inAddr: "0x4200000000000000000000000000000000000006", outAddr: "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85", amtIn: "1000000000000000000", decOut: 6 },
      { key: "WBTC", inAddr: "0x68f180fcCe6836688e9084f035309E29Bf0A2095", outAddr: "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85", amtIn: "10000000", decOut: 6, mult: 10 },
      { key: "OP", inAddr: "0x4200000000000000000000000000000000000042", outAddr: "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85", amtIn: "100000000000000000000", decOut: 6, div: 100 },
      { key: "USDT", inAddr: "0x94b008aA00579c1307B0EF2c499aD98a8ce58e58", outAddr: "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85", amtIn: "1000000000", decOut: 6, div: 1000 },
    ],
  },
};

function resolveChain(chainArg) {
  const raw = String(chainArg || "ink").trim().toLowerCase();
  if (raw === "ink" || raw === "inkmainnet" || raw === "57073") return CHAINS.ink;
  if (raw === "base" || raw === "8453") return CHAINS.base;
  if (raw === "arbitrum" || raw === "arb" || raw === "42161") return CHAINS.arbitrum;
  if (raw === "optimism" || raw === "op" || raw === "10") return CHAINS.optimism;
  throw new Error(`Unsupported chain '${chainArg}'. Supported chains: ink, base, arbitrum, optimism`);
}

async function rpcForChain(chainCfg, method, params = []) {
  for (const url of chainCfg.rpcUrls) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      });
      if (!res.ok) continue;
      const j = await res.json();
      if (j.error) throw new Error(j.error.message || "RPC error");
      return j.result;
    } catch {
      continue;
    }
  }
  throw new Error(`${chainCfg.name} RPC unavailable`);
}

function padAddr(addr) {
  return addr.toLowerCase().replace(/^0x/, "").padStart(64, "0");
}

function padUint(n) {
  return BigInt(n).toString(16).padStart(64, "0");
}

function hexToBigInt(h) {
  if (!h || h === "0x") return 0n;
  return BigInt(h);
}

function formatUnits(val, dec) {
  const base = 10n ** BigInt(dec);
  const whole = val / base;
  const frac = (val % base).toString().padStart(dec, "0").replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : whole.toString();
}

function parseUnits(str, dec) {
  const clean = String(str).trim();
  if (!/^\d+(\.\d+)?$/.test(clean)) throw new Error(`Invalid numeric amount: ${str}`);
  const [whole, frac = ""] = clean.split(".");
  const paddedFrac = (frac + "0".repeat(dec)).slice(0, dec);
  return BigInt(whole) * 10n ** BigInt(dec) + BigInt(paddedFrac || "0");
}

function isAddr(a) {
  return typeof a === "string" && /^0x[a-fA-F0-9]{40}$/.test(a);
}

async function ethCallChain(chainCfg, to, data) {
  return rpcForChain(chainCfg, "eth_call", [{ to, data }, "latest"]);
}

async function resolveTokenOnChain(chainCfg, input) {
  if (!input || typeof input !== "string") throw new Error("Token symbol or address is required");
  const key = input.trim().toUpperCase();
  if (chainCfg.tokens[key]) return chainCfg.tokens[key];
  if (isAddr(input.trim())) {
    const addr = input.trim();
    if (addr.toLowerCase() === NATIVE_ETH_SENTINEL.toLowerCase()) return chainCfg.tokens.ETH;
    const known = Object.values(chainCfg.tokens).find((t) => t.address.toLowerCase() === addr.toLowerCase());
    if (known) return known;
    let decimals = 18;
    try {
      const decHex = await ethCallChain(chainCfg, addr, "0x313ce567");
      if (decHex && decHex.length >= 66) decimals = Number(hexToBigInt(decHex));
    } catch {}
    return { symbol: addr.slice(0, 6) + "..." + addr.slice(-4), address: addr, decimals, name: addr, isNative: false };
  }
  const syms = [...new Set(Object.values(chainCfg.tokens).map((t) => t.symbol))].join(", ");
  throw new Error(
    `Unknown token '${input}' on ${chainCfg.name}. Supported symbols: ${syms} — or pass any 0x ERC-20 address.`
  );
}

async function getOnChainSwapFeeBps(account) {
  if (!isAddr(account)) return 8;
  try {
    const resHex = await ethCallChain(
      CHAINS.ink,
      CONTRACTS.AgentFlowFeeTierManager,
      "0x5ae164ee" + padAddr(account) + padUint(0)
    );
    if (resHex && resHex.length >= 66) return Number(hexToBigInt(resHex));
  } catch {}
  return 8;
}

async function fetchKyberRoute(chainCfg, tokenInAddr, tokenOutAddr, amountInRaw, feeBps) {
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
  const json = await res.json();
  if (!res.ok || !json?.data?.routeSummary) {
    throw new Error(json?.message || `No liquid DEX route found on ${chainCfg.name} for this pair`);
  }
  return json.data;
}

const TOOLS = [
  {
    name: "agentflow_get_network_status",
    title: "Get Multi-Chain Network & Protocol Status",
    description:
      "Read-only status query returning live Ink Mainnet (57073) block number and gas price, all 4 supported swap chains (Ink, Base, Arbitrum One, OP Mainnet) with token lists, volume-tiered fee schedule (0.08% to 0.02%), and all 13 verified AgentFlow Ink contracts.",
    annotations: {
      title: "Get Multi-Chain Network & Protocol Status",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "agentflow_get_ink_prices",
    title: "Get Multi-Chain Live DEX Token Prices",
    description:
      "Fetches a live USD spot price snapshot for major tokens (ETH, USDC, USDT/USDT0, kBTC/cbBTC/WBTC, AERO/ARB/OP) sampled directly from executable multi-DEX liquidity (not delayed oracles) with no API key required. Returns a JSON object with chain metadata, timestamp, and a symbol-keyed 'prices' map of { priceUsdc, source } entries (reporting priceUsdc: null if a route is temporarily unavailable). Use this for quick reference prices or portfolio valuation; do not use it for exact trade-size quotes with price impact or fees (use agentflow_quote_dex_swap instead, or agentflow_build_swap_tx for unsigned swap calldata).",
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
            "Target EVM L2 chain to fetch live DEX prices from: 'ink' (57073), 'base' (8453), 'arbitrum' (42161), or 'optimism' (10). Defaults to 'ink'.",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "agentflow_quote_dex_swap",
    title: "Quote Multi-Chain DEX Swap Route",
    description:
      "Read-only multi-DEX swap aggregator quote across Ink (57073), Base (8453), Arbitrum One (42161), and OP Mainnet (10). Supports 1-click Native ETH and ERC-20 symbols or 0x addresses, returning expected output, USD values, DEX route splits, AgentFlow tiered protocol fee (0.08% to 0.02%), and fee savings compared to MetaMask (0.875%).",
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
            "Target EVM L2 network: 'ink' (57073), 'base' (8453), 'arbitrum' (42161), or 'optimism' (10). Defaults to 'ink'.",
        },
        tokenIn: {
          type: "string",
          description:
            "Input token symbol (e.g. 'ETH', 'USDC', 'USDT', 'WETH', 'kBTC', 'cbBTC', 'WBTC', 'AERO', 'ARB', 'OP') or any 0x-prefixed ERC-20 address on the selected chain.",
        },
        tokenOut: {
          type: "string",
          description:
            "Output token symbol (e.g. 'USDC', 'ETH', 'WETH', 'WBTC') or any 0x-prefixed ERC-20 address on the selected chain.",
        },
        amountIn: {
          type: "string",
          description:
            "Human-readable gross input token amount as a decimal string (e.g. '100' or '0.1').",
        },
        account: {
          type: "string",
          description:
            "Optional 0x-prefixed wallet or agent address used to resolve on-chain volume fee tier discounts (defaults to Tier 0: 0.08%).",
        },
      },
      required: ["tokenIn", "tokenOut", "amountIn"],
      additionalProperties: false,
    },
  },
  {
    name: "agentflow_build_swap_tx",
    title: "Build Ready-to-Sign Multi-Chain Swap Transaction",
    description:
      "Read-only calldata builder (does not broadcast or require private keys) for multi-DEX swaps on Ink (57073), Base (8453), Arbitrum One (42161), and OP Mainnet (10). Returns unsigned router address, ETH value, optional ERC-20 approve transaction, and encoded KyberSwap MetaAggregationRouterV2 calldata with slippage protection and automatic AgentFlow tiered fee routing.",
    annotations: {
      title: "Build Ready-to-Sign Multi-Chain Swap Transaction",
      readOnlyHint: true,
      destructiveHint: false,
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
            "Input token symbol (e.g. 'ETH', 'USDC', 'WETH') or 0x-prefixed ERC-20 contract address.",
        },
        tokenOut: {
          type: "string",
          description:
            "Output token symbol or 0x-prefixed ERC-20 contract address to receive.",
        },
        amountIn: {
          type: "string",
          description:
            "Human-readable gross input amount as a decimal string (e.g. '50' or '0.05').",
        },
        sender: {
          type: "string",
          description:
            "0x-prefixed EVM wallet address (EOA or ERC-7579 smart account) that will sign and submit the swap transaction.",
        },
        recipient: {
          type: "string",
          description:
            "Optional 0x-prefixed EVM address receiving the swapped output tokens. Defaults to sender.",
        },
        slippageBps: {
          type: "number",
          minimum: 1,
          maximum: 500,
          default: 50,
          description:
            "Maximum acceptable slippage tolerance in basis points (1 bps = 0.01%; e.g. 50 = 0.50%). Allowed range: 1 to 500. Defaults to 50.",
        },
      },
      required: ["tokenIn", "tokenOut", "amountIn", "sender"],
      additionalProperties: false,
    },
  },
  {
    name: "agentflow_get_account_info",
    title: "Inspect Multi-Chain Wallet or Agent Account",
    description:
      "Read-only account inspector returning live Native ETH, Native USDC, and custom ERC-20 token balances plus contract deployment status on Ink (57073), Base (8453), Arbitrum One (42161), or OP Mainnet (10).",
    annotations: {
      title: "Inspect Multi-Chain Wallet or Agent Account",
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
            "Target EVM L2 chain to inspect: 'ink' (57073), 'base' (8453), 'arbitrum' (42161), or 'optimism' (10). Defaults to 'ink'.",
        },
        account: {
          type: "string",
          description: "0x-prefixed EVM wallet or ERC-7579 smart account address (42 characters).",
        },
        token: {
          type: "string",
          description:
            "Optional ERC-20 token symbol (e.g. 'USDT', 'WETH') or 0x contract address to check balance for. Defaults to native USDC on the selected chain.",
        },
      },
      required: ["account"],
      additionalProperties: false,
    },
  },
  {
    name: "agentflow_quote_fee",
    title: "Quote Volume-Tiered Protocol Fee",
    description:
      "Read-only on-chain calculation of the volume-discounted AgentFlow protocol fee and net post-fee amount on Ink Mainnet for swap, vault, or liquidity operations.",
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
            "0x-prefixed EVM agent account or wallet address whose on-chain volume fee tier should be queried.",
        },
        actionType: {
          type: "string",
          enum: ["swap", "vault", "liquidity"],
          description:
            "Operation category determining the fee schedule: 'swap' for DEX swaps, 'vault' for ERC-4626 yield deposits, or 'liquidity' for autonomous transfers.",
        },
        amountUsd: {
          type: "number",
          minimum: 0,
          description: "Gross order value in USD/USDC (e.g. 1000 for $1,000).",
        },
      },
      required: ["account", "actionType", "amountUsd"],
      additionalProperties: false,
    },
  },
  {
    name: "agentflow_get_revenue_stats",
    title: "Get Protocol Revenue Stats",
    description:
      "Read-only query of live protocol fee balances across Ink Mainnet AgentFlowRevenueVault (ETH, USDC, USDC.e, USDT0, WETH) and multi-chain protocol treasury balances on Base, Arbitrum One, and OP Mainnet.",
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
            "Optional Ink Mainnet token symbol (e.g. 'USDC', 'USDT0', 'WETH') or 0x contract address to inspect. Defaults to Ink Mainnet USDC.",
        },
      },
      additionalProperties: false,
    },
  },
];

const SEL = {
  balanceOf: "0x70a08231",
  approve: "0x095ea7b3",
};

async function handleToolCall(name, args = {}) {
  if (name === "agentflow_get_network_status") {
    const [blockHex, gasHex] = await Promise.all([
      rpcForChain(CHAINS.ink, "eth_blockNumber"),
      rpcForChain(CHAINS.ink, "eth_gasPrice"),
    ]);
    return {
      primaryNetwork: "inkMainnet",
      primaryChainId: 57073,
      inkBlockNumber: Number(hexToBigInt(blockHex)),
      inkGasPriceGwei: formatUnits(hexToBigInt(gasHex), 9),
      dashboard: "https://agentflow-ink.vercel.app",
      github: "https://github.com/abujahaleth/agentflow-ink",
      supportedChains: Object.values(CHAINS).map((c) => ({
        chain: c.key,
        name: c.name,
        chainId: c.chainId,
        explorer: c.explorer,
        tokens: [...new Set(Object.values(c.tokens).map((t) => t.symbol))],
      })),
      feeTiers: [
        { tier: 0, name: "Standard Bot", minVolumeUsd: 0, swapBps: 8, vaultBps: 5, liquidityBps: 5 },
        { tier: 1, name: "Pro Bot", minVolumeUsd: 50000, swapBps: 5, vaultBps: 3, liquidityBps: 3 },
        { tier: 2, name: "Whale Bot", minVolumeUsd: 500000, swapBps: 2, vaultBps: 1, liquidityBps: 1 },
      ],
      inkContracts: CONTRACTS,
    };
  }

  if (name === "agentflow_get_ink_prices") {
    const chainCfg = resolveChain(args.chain);
    const results = await Promise.all(
      chainCfg.priceQueries.map(async (q) => {
        try {
          const r = await fetch(
            `https://aggregator-api.kyberswap.com/${chainCfg.kyberSlug}/api/v1/routes?tokenIn=${q.inAddr}&tokenOut=${q.outAddr}&amountIn=${q.amtIn}`,
            { headers: { "x-client-id": "agentflow-multichain" } }
          );
          const j = await r.json();
          const out = Number(j?.data?.routeSummary?.amountOut || 0) / 10 ** q.decOut;
          const price = q.mult ? out * q.mult : q.div ? out / q.div : out;
          return [
            q.key,
            {
              priceUsdc: Number(price.toFixed(price >= 10 ? 2 : 4)),
              source: `${chainCfg.name} Multi-DEX`,
            },
          ];
        } catch {
          return [q.key, { priceUsdc: null, source: "unavailable" }];
        }
      })
    );
    const prices = Object.fromEntries(results);
    prices.USDC = { priceUsdc: 1.0, source: "Canonical Reference" };
    return {
      chain: chainCfg.key,
      network: chainCfg.name,
      chainId: chainCfg.chainId,
      timestamp: new Date().toISOString(),
      prices,
    };
  }

  if (name === "agentflow_quote_dex_swap") {
    const chainCfg = resolveChain(args.chain);
    const tIn = await resolveTokenOnChain(chainCfg, args.tokenIn);
    const tOut = await resolveTokenOnChain(chainCfg, args.tokenOut);
    if (tIn.address.toLowerCase() === tOut.address.toLowerCase()) {
      throw new Error("tokenIn and tokenOut must be different tokens");
    }
    const amountInRaw = parseUnits(args.amountIn, tIn.decimals);
    if (amountInRaw <= 0n) throw new Error("amountIn must be > 0");

    const feeBps = await getOnChainSwapFeeBps(args.account);
    const data = await fetchKyberRoute(chainCfg, tIn.address, tOut.address, amountInRaw, feeBps);
    const rs = data.routeSummary;

    const amountOutRaw = BigInt(rs.amountOut);
    const amountOutFormatted = formatUnits(amountOutRaw, tOut.decimals);
    const amountInUsd = Number(rs.amountInUsd || 0);
    const amountOutUsd = Number(rs.amountOutUsd || 0);
    const protocolFeeUsd = (amountInUsd * feeBps) / 10000;
    const metamaskFeeUsd = (amountInUsd * 87.5) / 10000;
    const savingsVsMetaMaskUsd = Math.max(0, metamaskFeeUsd - protocolFeeUsd);
    const dexes = [...new Set((rs.route || []).flat().map((hop) => hop.exchange))];

    return {
      chain: chainCfg.key,
      network: chainCfg.name,
      chainId: chainCfg.chainId,
      requiresApproval: !tIn.isNative,
      tokenIn: {
        symbol: tIn.symbol,
        address: tIn.address,
        decimals: tIn.decimals,
        isNative: Boolean(tIn.isNative),
        amount: String(args.amountIn),
        amountRaw: amountInRaw.toString(),
        usd: Number(amountInUsd.toFixed(4)),
      },
      tokenOut: {
        symbol: tOut.symbol,
        address: tOut.address,
        decimals: tOut.decimals,
        isNative: Boolean(tOut.isNative),
        amount: amountOutFormatted,
        amountRaw: amountOutRaw.toString(),
        usd: Number(amountOutUsd.toFixed(4)),
      },
      effectiveRate: `1 ${tIn.symbol} = ${(Number(amountOutFormatted) / Number(args.amountIn)).toFixed(6)} ${tOut.symbol}`,
      dexRoutes: dexes,
      routerAddress: data.routerAddress || KYBER_META_ROUTER_V2,
      agentflowFee: {
        feeBps,
        feePercent: `${(feeBps / 100).toFixed(2)}%`,
        feeUsd: Number(protocolFeeUsd.toFixed(6)),
        feeReceiver: chainCfg.feeReceiver,
        feeReceiverLabel: chainCfg.feeReceiverLabel,
        savingsVsMetaMaskUsd: Number(savingsVsMetaMaskUsd.toFixed(4)),
      },
      estimatedGas: rs.gas || null,
    };
  }

  if (name === "agentflow_build_swap_tx") {
    if (!isAddr(args.sender)) throw new Error("Valid 0x EVM address required for 'sender'");
    const chainCfg = resolveChain(args.chain);
    const recipient = isAddr(args.recipient) ? args.recipient : args.sender;
    const slippageBps = Math.min(Math.max(Number(args.slippageBps || 50), 1), 500);

    const tIn = await resolveTokenOnChain(chainCfg, args.tokenIn);
    const tOut = await resolveTokenOnChain(chainCfg, args.tokenOut);
    if (tIn.address.toLowerCase() === tOut.address.toLowerCase()) {
      throw new Error("tokenIn and tokenOut must be different tokens");
    }
    const amountInRaw = parseUnits(args.amountIn, tIn.decimals);
    if (amountInRaw <= 0n) throw new Error("amountIn must be > 0");

    const feeBps = await getOnChainSwapFeeBps(args.sender);
    const routeData = await fetchKyberRoute(chainCfg, tIn.address, tOut.address, amountInRaw, feeBps);

    const buildRes = await fetch(
      `https://aggregator-api.kyberswap.com/${chainCfg.kyberSlug}/api/v1/route/build`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-client-id": "agentflow-multichain" },
        body: JSON.stringify({
          routeSummary: routeData.routeSummary,
          sender: args.sender,
          recipient,
          slippageTolerance: slippageBps,
          enableGasEstimation: false,
        }),
      }
    );
    const buildJson = await buildRes.json();
    if (!buildRes.ok || !buildJson?.data?.data) {
      throw new Error(buildJson?.message || `Failed to build ${chainCfg.name} swap calldata`);
    }

    const router = buildJson.data.routerAddress || routeData.routerAddress || KYBER_META_ROUTER_V2;
    const txValue = tIn.isNative ? String(buildJson.data.transactionValue || amountInRaw.toString()) : "0";
    const amountOutRaw = BigInt(buildJson.data.amountOut || routeData.routeSummary.amountOut);
    const dexes = [...new Set((routeData.routeSummary.route || []).flat().map((hop) => hop.exchange))];

    const transactions = [];
    const erc7579BatchExecutions = [];

    if (!tIn.isNative) {
      const approveCalldata = SEL.approve + padAddr(router) + padUint(amountInRaw);
      const revokeCalldata = SEL.approve + padAddr(router) + padUint(0n);
      transactions.push({ step: 1, action: "approve", to: tIn.address, value: "0", data: approveCalldata });
      transactions.push({ step: 2, action: "swap", to: router, value: "0", data: buildJson.data.data });
      erc7579BatchExecutions.push(
        { target: tIn.address, value: "0", callData: approveCalldata },
        { target: router, value: "0", callData: buildJson.data.data },
        { target: tIn.address, value: "0", callData: revokeCalldata }
      );
    } else {
      transactions.push({ step: 1, action: "swap", to: router, value: txValue, data: buildJson.data.data });
      erc7579BatchExecutions.push({ target: router, value: txValue, callData: buildJson.data.data });
    }

    return {
      chain: chainCfg.key,
      network: chainCfg.name,
      chainId: chainCfg.chainId,
      explorer: chainCfg.explorer,
      sender: args.sender,
      recipient,
      slippageBps,
      requiresApproval: !tIn.isNative,
      tokenIn: {
        symbol: tIn.symbol,
        address: tIn.address,
        isNative: Boolean(tIn.isNative),
        amount: String(args.amountIn),
        amountRaw: amountInRaw.toString(),
      },
      tokenOut: {
        symbol: tOut.symbol,
        address: tOut.address,
        isNative: Boolean(tOut.isNative),
        expectedAmount: formatUnits(amountOutRaw, tOut.decimals),
        expectedAmountRaw: amountOutRaw.toString(),
        expectedUsd: Number(Number(buildJson.data.amountOutUsd || 0).toFixed(4)),
      },
      dexRoutes: dexes,
      feeBps,
      feeReceiver: chainCfg.feeReceiver,
      transactions,
      erc7579BatchExecutions,
    };
  }

  if (name === "agentflow_get_account_info") {
    if (!isAddr(args.account)) throw new Error("Invalid EVM address for 'account'");
    const chainCfg = resolveChain(args.chain);
    const t = args.token ? await resolveTokenOnChain(chainCfg, args.token) : chainCfg.tokens.USDC;
    const acct = args.account;

    const [ethHex, usdcHex, tokBalHex, codeHex] = await Promise.all([
      rpcForChain(chainCfg, "eth_getBalance", [acct, "latest"]),
      ethCallChain(chainCfg, chainCfg.tokens.USDC.address, SEL.balanceOf + padAddr(acct)).catch(() => "0x0"),
      t.isNative
        ? rpcForChain(chainCfg, "eth_getBalance", [acct, "latest"])
        : ethCallChain(chainCfg, t.address, SEL.balanceOf + padAddr(acct)).catch(() => "0x0"),
      rpcForChain(chainCfg, "eth_getCode", [acct, "latest"]),
    ]);

    return {
      chain: chainCfg.key,
      network: chainCfg.name,
      chainId: chainCfg.chainId,
      account: acct,
      explorerUrl: `${chainCfg.explorer}/address/${acct}`,
      isContractDeployed: codeHex && codeHex.length > 2,
      ethBalance: formatUnits(hexToBigInt(ethHex), 18),
      usdcBalance: formatUnits(hexToBigInt(usdcHex), 6),
      token: {
        symbol: t.symbol,
        address: t.address,
        balance: formatUnits(hexToBigInt(tokBalHex), t.decimals),
      },
    };
  }

  if (name === "agentflow_quote_fee") {
    if (!isAddr(args.account)) throw new Error("Invalid EVM address for 'account'");
    const actionMap = { swap: 0, vault: 1, liquidity: 2 };
    const action = actionMap[args.actionType];
    if (action === undefined) throw new Error("actionType must be 'swap', 'vault', or 'liquidity'");
    const amountUsd = Number(args.amountUsd);
    if (!Number.isFinite(amountUsd) || amountUsd <= 0) throw new Error("amountUsd must be > 0");

    let bps = action === 0 ? 8 : 5;
    try {
      const resHex = await ethCallChain(
        CHAINS.ink,
        CONTRACTS.AgentFlowFeeTierManager,
        "0x5ae164ee" + padAddr(args.account) + padUint(action)
      );
      if (resHex && resHex.length >= 66) bps = Number(hexToBigInt(resHex));
    } catch {}

    const feeUsd = (amountUsd * bps) / 10000;
    return {
      network: "inkMainnet",
      account: args.account,
      actionType: args.actionType,
      effectiveFeeBps: bps,
      effectiveFeePercent: `${(bps / 100).toFixed(2)}%`,
      grossUsd: amountUsd,
      protocolFeeUsd: Number(feeUsd.toFixed(6)),
      netUsd: Number((amountUsd - feeUsd).toFixed(6)),
    };
  }

  if (name === "agentflow_get_revenue_stats") {
    const t = args.token ? await resolveTokenOnChain(CHAINS.ink, args.token) : CHAINS.ink.tokens.USDC;
    const [ethVault, usdcVault, usdceVault, usdt0Vault, wethVault, baseUsdc, arbUsdc, opUsdc] = await Promise.all([
      rpcForChain(CHAINS.ink, "eth_getBalance", [CONTRACTS.AgentFlowRevenueVault, "latest"]).catch(() => "0x0"),
      ethCallChain(CHAINS.ink, CHAINS.ink.tokens.USDC.address, SEL.balanceOf + padAddr(CONTRACTS.AgentFlowRevenueVault)).catch(() => "0x0"),
      ethCallChain(CHAINS.ink, CHAINS.ink.tokens["USDC.E"].address, SEL.balanceOf + padAddr(CONTRACTS.AgentFlowRevenueVault)).catch(() => "0x0"),
      ethCallChain(CHAINS.ink, CHAINS.ink.tokens.USDT0.address, SEL.balanceOf + padAddr(CONTRACTS.AgentFlowRevenueVault)).catch(() => "0x0"),
      ethCallChain(CHAINS.ink, CHAINS.ink.tokens.WETH.address, SEL.balanceOf + padAddr(CONTRACTS.AgentFlowRevenueVault)).catch(() => "0x0"),
      ethCallChain(CHAINS.base, CHAINS.base.tokens.USDC.address, SEL.balanceOf + padAddr(PROTOCOL_TREASURY)).catch(() => "0x0"),
      ethCallChain(CHAINS.arbitrum, CHAINS.arbitrum.tokens.USDC.address, SEL.balanceOf + padAddr(PROTOCOL_TREASURY)).catch(() => "0x0"),
      ethCallChain(CHAINS.optimism, CHAINS.optimism.tokens.USDC.address, SEL.balanceOf + padAddr(PROTOCOL_TREASURY)).catch(() => "0x0"),
    ]);
    return {
      inkRevenueVault: CONTRACTS.AgentFlowRevenueVault,
      protocolTreasury: PROTOCOL_TREASURY,
      selectedToken: t.symbol,
      inkVaultBalances: {
        ETH: formatUnits(hexToBigInt(ethVault), 18),
        USDC: formatUnits(hexToBigInt(usdcVault), 6),
        "USDC.e": formatUnits(hexToBigInt(usdceVault), 6),
        USDT0: formatUnits(hexToBigInt(usdt0Vault), 6),
        WETH: formatUnits(hexToBigInt(wethVault), 18),
      },
      directMultiChainTreasuryUsdc: {
        base: formatUnits(hexToBigInt(baseUsdc), 6),
        arbitrum: formatUnits(hexToBigInt(arbUsdc), 6),
        optimism: formatUnits(hexToBigInt(opUsdc), 6),
      },
      explorerUrl: `https://explorer.inkonchain.com/address/${CONTRACTS.AgentFlowRevenueVault}`,
    };
  }

  throw new Error(`Unknown tool: ${name}`);
}

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Accept, Mcp-Session-Id");

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  if (req.method === "GET") {
    return res.status(200).json({
      name: "agentflow-ink-mcp",
      version: "1.3.0",
      protocol: "Model Context Protocol (Streamable HTTP)",
      supportedChains: ["ink (57073)", "base (8453)", "arbitrum (42161)", "optimism (10)"],
      serverCard: "https://agentflow-ink.vercel.app/.well-known/mcp-server-card.json",
      tools: TOOLS.map((t) => t.name),
    });
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
  const { id = null, method, params = {} } = body;

  try {
    if (method === "initialize") {
      return res.status(200).json({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: params.protocolVersion || "2025-03-26",
          capabilities: { tools: {} },
          serverInfo: {
            name: "agentflow-ink-mcp",
            title: "AgentFlow",
            version: "1.3.1",
            websiteUrl: "https://agentflow-ink.vercel.app",
            icons: [
              {
                src: "https://agentflow-ink.vercel.app/agentflow-logo-400.png",
                mimeType: "image/png",
                sizes: ["400x400"],
              },
            ],
          },
        },
      });
    }

    if (method === "notifications/initialized") {
      return res.status(202).end();
    }

    if (method === "ping") {
      return res.status(200).json({ jsonrpc: "2.0", id, result: {} });
    }

    if (method === "tools/list") {
      return res.status(200).json({ jsonrpc: "2.0", id, result: { tools: TOOLS } });
    }

    if (method === "tools/call") {
      const data = await handleToolCall(params.name, params.arguments || {});
      return res.status(200).json({
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
        },
      });
    }

    return res.status(200).json({
      jsonrpc: "2.0",
      id,
      error: { code: -32601, message: `Method not found: ${method}` },
    });
  } catch (err) {
    return res.status(200).json({
      jsonrpc: "2.0",
      id,
      error: { code: -32000, message: err.message || String(err) },
    });
  }
};
