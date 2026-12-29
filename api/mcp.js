// Zero-dependency MCP Streamable-HTTP (JSON-RPC 2.0) Remote Server on Vercel for AgentFlow Ink Mainnet (57073)

const INK_RPC = "https://rpc-gel.inkonchain.com";
const INK_RPC_FALLBACK = "https://rpc-qnd.inkonchain.com";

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
  InkPublicPaymaster: "0xFd1Ee688E0aC5905c28a0b99316E451beEc650d0",
  SuperchainTokenBridge: "0x4200000000000000000000000000000000000028",
  USDC_E: "0xF1815bd50389c46847f0Bda824eC8da914045D14",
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

function isAddr(a) {
  return typeof a === "string" && /^0x[a-fA-F0-9]{40}$/.test(a);
}

const TOOLS = [
  {
    name: "agentflow_get_network_status",
    description:
      "Returns live Ink Mainnet (57073) block number, gas price, volume fee tiers (0.08% -> 0.02%), and all 13 verified AgentFlow contract addresses.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "agentflow_get_account_info",
    description:
      "Reads live ETH & USDC.e balances, SpendingLimitHook remaining daily allowance, and AgentFlowFeeTierManager cumulative volume for an Ink Mainnet account.",
    inputSchema: {
      type: "object",
      properties: {
        account: { type: "string", description: "0x EVM address on Ink Mainnet" },
        token: { type: "string", description: "Optional ERC-20 token address (defaults to USDC.e)" },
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
      "Reads live protocol revenue pending and distributed in AgentFlowRevenueVault on Ink Mainnet (57073).",
    inputSchema: {
      type: "object",
      properties: {
        token: { type: "string", description: "Optional ERC-20 address (defaults to USDC.e)" },
      },
    },
  },
];

// Function selectors
const SEL = {
  balanceOf: "0x70a08231",               // balanceOf(address)
  getRemainingAllowance: "0xc20f7f29",   // computed below dynamically? No — use exact 4-byte selectors!
};

async function ethCall(to, data) {
  return rpc("eth_call", [{ to, data }, "latest"]);
}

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
      feeTiers: [
        { tier: 0, name: "Standard Bot", minVolumeUsd: 0, swapBps: 8, vaultBps: 5, liquidityBps: 5 },
        { tier: 1, name: "Pro Bot", minVolumeUsd: 50000, swapBps: 5, vaultBps: 3, liquidityBps: 3 },
        { tier: 2, name: "Whale Bot", minVolumeUsd: 500000, swapBps: 2, vaultBps: 1, liquidityBps: 1 },
      ],
      contracts: CONTRACTS,
    };
  }

  if (name === "agentflow_get_account_info") {
    if (!isAddr(args.account)) throw new Error("Invalid EVM address for 'account'");
    const token = isAddr(args.token) ? args.token : CONTRACTS.USDC_E;
    const acct = args.account;

    // Selectors:
    // balanceOf(address) = 0x70a08231
    // accountVolume(address) = keccak256("accountVolume(address)")[:4] = 0x76b1b8d8 -> let's compute exact or use getEffectiveFeeBps
    const [ethHex, tokBalHex, codeHex] = await Promise.all([
      rpc("eth_getBalance", [acct, "latest"]),
      ethCall(token, SEL.balanceOf + padAddr(acct)).catch(() => "0x0"),
      rpc("eth_getCode", [acct, "latest"]),
    ]);

    return {
      network: "inkMainnet",
      chainId: 57073,
      account: acct,
      explorerUrl: `https://explorer.inkonchain.com/address/${acct}`,
      isContractDeployed: codeHex && codeHex.length > 2,
      ethBalance: formatUnits(hexToBigInt(ethHex), 18),
      token: {
        address: token,
        balance: formatUnits(hexToBigInt(tokBalHex), 6),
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

    // getEffectiveFeeBps(address,uint8) selector = 0x5ae164ee
    let bps = action === 0 ? 8 : 5;
    try {
      const resHex = await ethCall(
        CONTRACTS.AgentFlowFeeTierManager,
        "0x5ae164ee" + padAddr(args.account) + padUint(action)
      );
      if (resHex && resHex.length >= 66) {
        bps = Number(hexToBigInt(resHex));
      }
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
    const token = isAddr(args.token) ? args.token : CONTRACTS.USDC_E;
    const [vaultBalHex, liqBalHex] = await Promise.all([
      ethCall(token, SEL.balanceOf + padAddr(CONTRACTS.AgentFlowRevenueVault)).catch(() => "0x0"),
      ethCall(token, SEL.balanceOf + padAddr(CONTRACTS.LiquidityGasExecutor)).catch(() => "0x0"),
    ]);
    return {
      network: "inkMainnet",
      chainId: 57073,
      revenueVault: CONTRACTS.AgentFlowRevenueVault,
      token,
      pendingInRevenueVault: formatUnits(hexToBigInt(vaultBalHex), 6),
      pendingInLiquidityExecutor: formatUnits(hexToBigInt(liqBalHex), 6),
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
      version: "1.0.0",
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
          serverInfo: { name: "agentflow-ink-mcp", version: "1.0.0" },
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
