// Zero-dependency MCP Streamable-HTTP (JSON-RPC 2.0) Remote Server on Vercel for AgentFlow Ink Mainnet (57073)
// Includes live Ink Mainnet multi-DEX aggregation (Uniswap V4, Aero Slipstream, Velodrome Slipstream, Uniswap V3)
// with Native ETH + ERC-20 support, live market prices, and automatic tiered fee routing to AgentFlowRevenueVault.

const INK_RPC = "https://rpc-gel.inkonchain.com";
const INK_RPC_FALLBACK = "https://rpc-qnd.inkonchain.com";
const KYBER_INK_API = "https://aggregator-api.kyberswap.com/ink/api/v1";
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
  ETH: NATIVE_ETH_SENTINEL,
  USDC: "0x2D270e6886d130D724215A266106e6832161EAEd",
  USDC_E: "0xF1815bd50389c46847f0Bda824eC8da914045D14",
  USDT0: "0x0200C29006150606B650577BBE7B6248F58470c1",
  USDG: "0xe343167631d89B6Ffc58B88d6b7fB0228795491D",
  WETH: "0x4200000000000000000000000000000000000006",
  KBTC: "0x73E0C0d45E048D25Fc26Fa3159b0aA04BfA4Db98",
};

const INK_TOKENS = {
  ETH: { symbol: "ETH", address: NATIVE_ETH_SENTINEL, decimals: 18, name: "Ether (Native)", isNative: true },
  USDC: { symbol: "USDC", address: CONTRACTS.USDC, decimals: 6, name: "USD Coin (Native)", isNative: false },
  "USDC.E": { symbol: "USDC.e", address: CONTRACTS.USDC_E, decimals: 6, name: "Bridged USDC.e", isNative: false },
  USDC_E: { symbol: "USDC.e", address: CONTRACTS.USDC_E, decimals: 6, name: "Bridged USDC.e", isNative: false },
  USDT0: { symbol: "USD₮0", address: CONTRACTS.USDT0, decimals: 6, name: "Tether USD₮0", isNative: false },
  USDT: { symbol: "USD₮0", address: CONTRACTS.USDT0, decimals: 6, name: "Tether USD₮0", isNative: false },
  USDG: { symbol: "USDG", address: CONTRACTS.USDG, decimals: 6, name: "Global Dollar (USDG)", isNative: false },
  WETH: { symbol: "WETH", address: CONTRACTS.WETH, decimals: 18, name: "Wrapped Ether", isNative: false },
  KBTC: { symbol: "kBTC", address: CONTRACTS.KBTC, decimals: 8, name: "Kraken Wrapped BTC", isNative: false },
  BTC: { symbol: "kBTC", address: CONTRACTS.KBTC, decimals: 8, name: "Kraken Wrapped BTC", isNative: false },
};

async function rpc(method, params = []) {
  for (const url of [INK_RPC, INK_RPC_FALLBACK]) {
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
  throw new Error("Ink Mainnet RPC unavailable");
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

async function ethCall(to, data) {
  return rpc("eth_call", [{ to, data }, "latest"]);
}

async function resolveToken(input) {
  if (!input || typeof input !== "string") throw new Error("Token symbol or address is required");
  const key = input.trim().toUpperCase();
  if (INK_TOKENS[key]) return INK_TOKENS[key];
  if (isAddr(input.trim())) {
    const addr = input.trim();
    if (addr.toLowerCase() === NATIVE_ETH_SENTINEL.toLowerCase()) return INK_TOKENS.ETH;
    const known = Object.values(INK_TOKENS).find((t) => t.address.toLowerCase() === addr.toLowerCase());
    if (known) return known;
    let decimals = 18;
    try {
      const decHex = await ethCall(addr, "0x313ce567");
      if (decHex && decHex.length >= 66) decimals = Number(hexToBigInt(decHex));
    } catch {}
    return { symbol: addr.slice(0, 6) + "..." + addr.slice(-4), address: addr, decimals, name: addr, isNative: false };
  }
  throw new Error(
    `Unknown token '${input}'. Supported symbols: ETH, USDC, USDC.e, USDT0, USDG, WETH, kBTC — or pass any 0x ERC-20 address on Ink Mainnet.`
  );
}

async function getOnChainSwapFeeBps(account) {
  if (!isAddr(account)) return 8;
  try {
    const resHex = await ethCall(
      CONTRACTS.AgentFlowFeeTierManager,
      "0x5ae164ee" + padAddr(account) + padUint(0)
    );
    if (resHex && resHex.length >= 66) return Number(hexToBigInt(resHex));
  } catch {}
  return 8;
}

async function fetchKyberRoute(tokenInAddr, tokenOutAddr, amountInRaw, feeBps) {
  const params = new URLSearchParams({
    tokenIn: tokenInAddr,
    tokenOut: tokenOutAddr,
    amountIn: amountInRaw.toString(),
    feeAmount: String(feeBps),
    feeReceiver: CONTRACTS.AgentFlowRevenueVault,
    isInBps: "true",
    chargeFeeBy: "currency_in",
  });
  const res = await fetch(`${KYBER_INK_API}/routes?${params.toString()}`, {
    headers: { "x-client-id": "agentflow-ink" },
  });
  const json = await res.json();
  if (!res.ok || !json?.data?.routeSummary) {
    throw new Error(json?.message || "No liquid DEX route found on Ink Mainnet for this pair");
  }
  return json.data;
}

const TOOLS = [
  {
    name: "agentflow_get_network_status",
    description:
      "Returns live Ink Mainnet (57073) block number, gas price, supported Ink tokens (ETH, USDC, USDC.e, USDT0, USDG, WETH, kBTC), volume fee tiers (0.08% -> 0.02%), and all 13 verified AgentFlow contract addresses.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "agentflow_get_ink_prices",
    description:
      "Fetches real-time executable Ink Mainnet (57073) token prices in USD (ETH, kBTC, USDC, USDC.e, USDT0, USDG) directly from live multi-DEX liquidity.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "agentflow_quote_dex_swap",
    description:
      "Fetches a live multi-DEX aggregated swap quote on Ink Mainnet (57073) across Uniswap V4, Aero Slipstream, Velodrome Slipstream, Uniswap V3, Curve, and InkySwap — supports Native ETH and ERC-20 tokens (ETH, USDC, USDC.e, USDT0, USDG, WETH, kBTC) with exact output, USD value, DEX routes, AgentFlow tiered protocol fee (0.08% -> 0.02%), and savings vs MetaMask (0.875%).",
    inputSchema: {
      type: "object",
      properties: {
        tokenIn: {
          type: "string",
          description: "Input token symbol (ETH, USDC, USDC.e, USDT0, USDG, WETH, kBTC) or 0x ERC-20 address",
        },
        tokenOut: {
          type: "string",
          description: "Output token symbol (ETH, WETH, USDC, USDC.e, USDT0, USDG, kBTC) or 0x ERC-20 address",
        },
        amountIn: {
          type: "string",
          description: "Human-readable gross input amount (e.g. '100' for 100 USDC or '0.1' for 0.1 ETH)",
        },
        account: {
          type: "string",
          description: "Optional 0x wallet/agent address to check on-chain volume fee tier (defaults to Tier 0: 0.08%)",
        },
      },
      required: ["tokenIn", "tokenOut", "amountIn"],
    },
  },
  {
    name: "agentflow_build_swap_tx",
    description:
      "Builds ready-to-sign Ink Mainnet (57073) multi-DEX swap calldata (1-click native ETH swap with no approval needed, or ERC-20 approve + KyberSwap MetaAggregationRouterV2 swap) with slippage protection and native on-chain AgentFlow tiered fee routing to AgentFlowRevenueVault. Works for both standard EOAs and ERC-7579 AgentFlowAccounts.",
    inputSchema: {
      type: "object",
      properties: {
        tokenIn: {
          type: "string",
          description: "Input token symbol (ETH, USDC, USDC.e, USDT0, USDG, WETH, kBTC) or 0x ERC-20 address",
        },
        tokenOut: {
          type: "string",
          description: "Output token symbol (ETH, WETH, USDC, USDC.e, USDT0, USDG, kBTC) or 0x ERC-20 address",
        },
        amountIn: {
          type: "string",
          description: "Human-readable gross input amount (e.g. '50' or '0.05')",
        },
        sender: {
          type: "string",
          description: "0x address executing the swap (EOA wallet or ERC-7579 AgentFlowAccount)",
        },
        recipient: {
          type: "string",
          description: "Optional 0x output recipient address (defaults to sender)",
        },
        slippageBps: {
          type: "number",
          description: "Slippage tolerance in basis points (default 50 = 0.50%, max 500 = 5.00%)",
        },
      },
      required: ["tokenIn", "tokenOut", "amountIn", "sender"],
    },
  },
  {
    name: "agentflow_get_account_info",
    description:
      "Reads live Native ETH, Native USDC, USDC.e, and custom ERC-20 balances plus contract deployment status for an Ink Mainnet account.",
    inputSchema: {
      type: "object",
      properties: {
        account: { type: "string", description: "0x EVM address on Ink Mainnet" },
        token: { type: "string", description: "Optional token symbol or 0x address (defaults to USDC)" },
      },
      required: ["account"],
    },
  },
  {
    name: "agentflow_quote_fee",
    description:
      "Quotes the live on-chain volume-tiered protocol fee and net amount on Ink Mainnet for swap, vault, or liquidity actions.",
    inputSchema: {
      type: "object",
      properties: {
        account: { type: "string", description: "Agent account address (0x...)" },
        actionType: { type: "string", enum: ["swap", "vault", "liquidity"] },
        amountUsd: { type: "number", description: "Gross order size in USD/USDC" },
      },
      required: ["account", "actionType", "amountUsd"],
    },
  },
  {
    name: "agentflow_get_revenue_stats",
    description:
      "Reads live protocol revenue pending across Native ETH, USDC, USDC.e, USDT0, and WETH in AgentFlowRevenueVault on Ink Mainnet (57073).",
    inputSchema: {
      type: "object",
      properties: {
        token: { type: "string", description: "Optional token symbol or 0x address (defaults to USDC)" },
      },
    },
  },
];

const SEL = {
  balanceOf: "0x70a08231",
  approve: "0x095ea7b3",
};

async function handleToolCall(name, args = {}) {
  if (name === "agentflow_get_network_status") {
    const [blockHex, gasHex] = await Promise.all([rpc("eth_blockNumber"), rpc("eth_gasPrice")]);
    return {
      network: "inkMainnet",
      chainId: 57073,
      blockNumber: Number(hexToBigInt(blockHex)),
      gasPriceGwei: formatUnits(hexToBigInt(gasHex), 9),
      explorer: "https://explorer.inkonchain.com",
      dashboard: "https://agentflow-ink.vercel.app",
      github: "https://github.com/abujahaleth/agentflow-ink",
      supportedDexes: [
        "Uniswap V4 (Ink)",
        "Aero Slipstream (Ink)",
        "Velodrome Slipstream (Ink)",
        "Uniswap V3 (Ink)",
        "Curve (Ink)",
        "InkySwap",
      ],
      canonicalTokens: {
        ETH: INK_TOKENS.ETH,
        USDC: INK_TOKENS.USDC,
        "USDC.e": INK_TOKENS["USDC.E"],
        USDT0: INK_TOKENS.USDT0,
        USDG: INK_TOKENS.USDG,
        WETH: INK_TOKENS.WETH,
        kBTC: INK_TOKENS.KBTC,
      },
      feeTiers: [
        { tier: 0, name: "Standard Bot", minVolumeUsd: 0, swapBps: 8, vaultBps: 5, liquidityBps: 5 },
        { tier: 1, name: "Pro Bot", minVolumeUsd: 50000, swapBps: 5, vaultBps: 3, liquidityBps: 3 },
        { tier: 2, name: "Whale Bot", minVolumeUsd: 500000, swapBps: 2, vaultBps: 1, liquidityBps: 1 },
      ],
      contracts: CONTRACTS,
    };
  }

  if (name === "agentflow_get_ink_prices") {
    const queries = [
      { key: "ETH", inAddr: CONTRACTS.WETH, outAddr: CONTRACTS.USDC, amtIn: "1000000000000000000", decOut: 6 },
      { key: "kBTC", inAddr: CONTRACTS.KBTC, outAddr: CONTRACTS.USDC, amtIn: "10000000", decOut: 6, mult: 10 },
      { key: "USDT0", inAddr: CONTRACTS.USDT0, outAddr: CONTRACTS.USDC, amtIn: "1000000000", decOut: 6, div: 1000 },
      { key: "USDC.e", inAddr: CONTRACTS.USDC_E, outAddr: CONTRACTS.USDC, amtIn: "1000000000", decOut: 6, div: 1000 },
      { key: "USDG", inAddr: CONTRACTS.USDG, outAddr: CONTRACTS.USDC, amtIn: "1000000000", decOut: 6, div: 1000 },
    ];
    const results = await Promise.all(
      queries.map(async (q) => {
        try {
          const r = await fetch(
            `${KYBER_INK_API}/routes?tokenIn=${q.inAddr}&tokenOut=${q.outAddr}&amountIn=${q.amtIn}`,
            { headers: { "x-client-id": "agentflow-ink" } }
          );
          const j = await r.json();
          const out = Number(j?.data?.routeSummary?.amountOut || 0) / 10 ** q.decOut;
          const price = q.mult ? out * q.mult : q.div ? out / q.div : out;
          return [q.key, { priceUsdc: Number(price.toFixed(q.key === "ETH" || q.key === "kBTC" ? 2 : 4)), source: "Ink Multi-DEX" }];
        } catch {
          return [q.key, { priceUsdc: null, source: "unavailable" }];
        }
      })
    );
    const prices = Object.fromEntries(results);
    prices.USDC = { priceUsdc: 1.0, source: "Canonical Reference" };
    return {
      network: "inkMainnet",
      chainId: 57073,
      timestamp: new Date().toISOString(),
      prices,
    };
  }

  if (name === "agentflow_quote_dex_swap") {
    const tIn = await resolveToken(args.tokenIn);
    const tOut = await resolveToken(args.tokenOut);
    if (tIn.address.toLowerCase() === tOut.address.toLowerCase()) {
      throw new Error("tokenIn and tokenOut must be different tokens");
    }
    const amountInRaw = parseUnits(args.amountIn, tIn.decimals);
    if (amountInRaw <= 0n) throw new Error("amountIn must be > 0");

    const feeBps = await getOnChainSwapFeeBps(args.account);
    const data = await fetchKyberRoute(tIn.address, tOut.address, amountInRaw, feeBps);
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
      network: "inkMainnet",
      chainId: 57073,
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
        revenueVault: CONTRACTS.AgentFlowRevenueVault,
        savingsVsMetaMaskUsd: Number(savingsVsMetaMaskUsd.toFixed(4)),
      },
      estimatedGas: rs.gas || null,
    };
  }

  if (name === "agentflow_build_swap_tx") {
    if (!isAddr(args.sender)) throw new Error("Valid 0x EVM address required for 'sender'");
    const recipient = isAddr(args.recipient) ? args.recipient : args.sender;
    const slippageBps = Math.min(Math.max(Number(args.slippageBps || 50), 1), 500);

    const tIn = await resolveToken(args.tokenIn);
    const tOut = await resolveToken(args.tokenOut);
    if (tIn.address.toLowerCase() === tOut.address.toLowerCase()) {
      throw new Error("tokenIn and tokenOut must be different tokens");
    }
    const amountInRaw = parseUnits(args.amountIn, tIn.decimals);
    if (amountInRaw <= 0n) throw new Error("amountIn must be > 0");

    const feeBps = await getOnChainSwapFeeBps(args.sender);
    const routeData = await fetchKyberRoute(tIn.address, tOut.address, amountInRaw, feeBps);

    const buildRes = await fetch(`${KYBER_INK_API}/route/build`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-client-id": "agentflow-ink" },
      body: JSON.stringify({
        routeSummary: routeData.routeSummary,
        sender: args.sender,
        recipient,
        slippageTolerance: slippageBps,
        enableGasEstimation: false,
      }),
    });
    const buildJson = await buildRes.json();
    if (!buildRes.ok || !buildJson?.data?.data) {
      throw new Error(buildJson?.message || "Failed to build Ink Mainnet swap calldata");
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
      network: "inkMainnet",
      chainId: 57073,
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
      revenueVault: CONTRACTS.AgentFlowRevenueVault,
      transactions,
      erc7579BatchExecutions,
    };
  }

  if (name === "agentflow_get_account_info") {
    if (!isAddr(args.account)) throw new Error("Invalid EVM address for 'account'");
    const t = args.token ? await resolveToken(args.token) : INK_TOKENS.USDC;
    const acct = args.account;

    const [ethHex, usdcHex, usdceHex, tokBalHex, codeHex] = await Promise.all([
      rpc("eth_getBalance", [acct, "latest"]),
      ethCall(CONTRACTS.USDC, SEL.balanceOf + padAddr(acct)).catch(() => "0x0"),
      ethCall(CONTRACTS.USDC_E, SEL.balanceOf + padAddr(acct)).catch(() => "0x0"),
      t.isNative ? rpc("eth_getBalance", [acct, "latest"]) : ethCall(t.address, SEL.balanceOf + padAddr(acct)).catch(() => "0x0"),
      rpc("eth_getCode", [acct, "latest"]),
    ]);

    return {
      network: "inkMainnet",
      chainId: 57073,
      account: acct,
      explorerUrl: `https://explorer.inkonchain.com/address/${acct}`,
      isContractDeployed: codeHex && codeHex.length > 2,
      ethBalance: formatUnits(hexToBigInt(ethHex), 18),
      usdcBalance: formatUnits(hexToBigInt(usdcHex), 6),
      usdcEBalance: formatUnits(hexToBigInt(usdceHex), 6),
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
      const resHex = await ethCall(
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
    const t = args.token ? await resolveToken(args.token) : INK_TOKENS.USDC;
    const [ethVault, usdcVault, usdceVault, usdt0Vault, wethVault, customVault, liqBal] = await Promise.all([
      rpc("eth_getBalance", [CONTRACTS.AgentFlowRevenueVault, "latest"]).catch(() => "0x0"),
      ethCall(CONTRACTS.USDC, SEL.balanceOf + padAddr(CONTRACTS.AgentFlowRevenueVault)).catch(() => "0x0"),
      ethCall(CONTRACTS.USDC_E, SEL.balanceOf + padAddr(CONTRACTS.AgentFlowRevenueVault)).catch(() => "0x0"),
      ethCall(CONTRACTS.USDT0, SEL.balanceOf + padAddr(CONTRACTS.AgentFlowRevenueVault)).catch(() => "0x0"),
      ethCall(CONTRACTS.WETH, SEL.balanceOf + padAddr(CONTRACTS.AgentFlowRevenueVault)).catch(() => "0x0"),
      t.isNative
        ? rpc("eth_getBalance", [CONTRACTS.AgentFlowRevenueVault, "latest"]).catch(() => "0x0")
        : ethCall(t.address, SEL.balanceOf + padAddr(CONTRACTS.AgentFlowRevenueVault)).catch(() => "0x0"),
      t.isNative
        ? Promise.resolve("0x0")
        : ethCall(t.address, SEL.balanceOf + padAddr(CONTRACTS.LiquidityGasExecutor)).catch(() => "0x0"),
    ]);
    return {
      network: "inkMainnet",
      chainId: 57073,
      revenueVault: CONTRACTS.AgentFlowRevenueVault,
      selectedToken: {
        symbol: t.symbol,
        address: t.address,
        pendingInVault: formatUnits(hexToBigInt(customVault), t.decimals),
        pendingInLiquidityExecutor: formatUnits(hexToBigInt(liqBal), t.decimals),
      },
      vaultBalances: {
        ETH: formatUnits(hexToBigInt(ethVault), 18),
        USDC: formatUnits(hexToBigInt(usdcVault), 6),
        "USDC.e": formatUnits(hexToBigInt(usdceVault), 6),
        USDT0: formatUnits(hexToBigInt(usdt0Vault), 6),
        WETH: formatUnits(hexToBigInt(wethVault), 18),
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
      version: "1.2.0",
      protocol: "Model Context Protocol (Streamable HTTP)",
      network: "Ink Mainnet (57073)",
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
          serverInfo: { name: "agentflow-ink-mcp", version: "1.2.0" },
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
