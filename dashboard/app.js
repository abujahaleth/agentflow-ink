import { ethers } from "https://cdn.jsdelivr.net/npm/ethers@6.13.5/+esm";

const INK_MAINNET = {
  chainId: 57073,
  chainIdHex: "0xdef1",
  name: "Ink",
  rpcUrls: ["https://rpc-gel.inkonchain.com", "https://rpc-qnd.inkonchain.com"],
  explorer: "https://explorer.inkonchain.com",
  superchainBridge: "0x4200000000000000000000000000000000000028",
  inkPublicPaymaster: "0xFd1Ee688E0aC5905c28a0b99316E451beEc650d0",
  usdcE: "0xF1815bd50389c46847f0Bda824eC8da914045D14",
  usdcNative: "0x2D270e6886d130D724215A266106e6832161EAEd",
  contracts: {
    AgentFlowAccountFactory: "0x15a4493Df8F7b815F118Fe381f5Ba4c3D2f9Fa82",
    AgentFlowAccountImplementation: "0xC2d3b29FF99FA6Ee401086F1e31574fB075AF918",
    ECDSAValidator: "0xAEFA8A8722616C6d5Cdd8725C42CFF56AFD6b422",
    SmartSessionsValidator: "0x0628FC492FAf3C0d2bc87fe31AB7De111a9c2986",
    LiquidityGasExecutor: "0xAed71323A6684880834C4c08C2C4349F59c5ca77",
    AgentDeFiExecutor: "0x995139624a1AA422E15Fcd6b500662F721F45140",
    AgentCallbackFallback: "0xE6ACcc82503047Bfd0D01bafBA05269B54b2e893",
    SpendingLimitHook: "0xc06AcC7ECA369cA0Fb0aeCe84386d260EE9394aA",
    InkPaymasterAdapter: "0x49054b529e76a44Aab4ea192F7166E18709E8065",
    EIP7702DelegationHelper: "0xF48AA7FeD47B595a8799E4fA9b00c32ac98d2559",
    AgentFlowSuperchainERC20: "0xb1568Fc49ad00f1e44EFB1De654f658A9b29e953",
    AgentFlowFeeTierManager: "0xf45EE71D7d2E7C863CEC172C77c4531a0Da0D11C",
    AgentFlowRevenueVault: "0xea81648C5f87eca9e038779fcdB7633bBDb9bbE8",
  },
};

const TOKEN_STYLES = {
  ETH: { glyph: "Ξ", bg: "#627eea" },
  WETH: { glyph: "W", bg: "#ec4899" },
  USDC: { glyph: "$", bg: "#2775ca" },
  "USDC.e": { glyph: "$", bg: "#3b82f6" },
  USDT0: { glyph: "₮", bg: "#26a17b" },
  USDT: { glyph: "₮", bg: "#26a17b" },
  USDG: { glyph: "$", bg: "#10b981" },
  kBTC: { glyph: "₿", bg: "#f7931a" },
  cbBTC: { glyph: "₿", bg: "#f7931a" },
  WBTC: { glyph: "₿", bg: "#f7931a" },
  AERO: { glyph: "A", bg: "#2563eb" },
  ARB: { glyph: "A", bg: "#28a0f0" },
  OP: { glyph: "O", bg: "#ff0420" },
};

const SWAP_CHAINS = {
  ink: {
    key: "ink",
    chainId: 57073,
    chainIdHex: "0xdef1",
    name: "Ink",
    rpcUrls: ["https://rpc-gel.inkonchain.com", "https://rpc-qnd.inkonchain.com"],
    explorer: "https://explorer.inkonchain.com",
    tokens: [
      { value: "ETH", address: ethers.ZeroAddress, decimals: 18, isNative: true },
      { value: "USDC", address: "0x2D270e6886d130D724215A266106e6832161EAEd", decimals: 6 },
      { value: "USDC.e", address: "0xF1815bd50389c46847f0Bda824eC8da914045D14", decimals: 6 },
      { value: "USDT0", address: "0x0200C29006150606B650577BBE7B6248F58470c1", decimals: 6 },
      { value: "USDG", address: "0xe343167631d89B6Ffc58B88d6b7fB0228795491D", decimals: 6 },
      { value: "WETH", address: "0x4200000000000000000000000000000000000006", decimals: 18 },
      { value: "kBTC", address: "0x73E0C0d45E048D25Fc26Fa3159b0aA04BfA4Db98", decimals: 8 },
    ],
  },
  base: {
    key: "base",
    chainId: 8453,
    chainIdHex: "0x2105",
    name: "Base",
    rpcUrls: ["https://mainnet.base.org"],
    explorer: "https://basescan.org",
    tokens: [
      { value: "ETH", address: ethers.ZeroAddress, decimals: 18, isNative: true },
      { value: "USDC", address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", decimals: 6 },
      { value: "USDT", address: "0xfde4C96c8593536E31F229EA8f37b2ADa2699bb2", decimals: 6 },
      { value: "WETH", address: "0x4200000000000000000000000000000000000006", decimals: 18 },
      { value: "cbBTC", address: "0xcbB7C0000aB88B473b1f5aFd9ef808440eed33Bf", decimals: 8 },
      { value: "AERO", address: "0x940181a94A35A4569E4529A3CDfB74e38FD98631", decimals: 18 },
    ],
  },
  arbitrum: {
    key: "arbitrum",
    chainId: 42161,
    chainIdHex: "0xa4b1",
    name: "Arbitrum",
    rpcUrls: ["https://arb1.arbitrum.io/rpc"],
    explorer: "https://arbiscan.io",
    tokens: [
      { value: "ETH", address: ethers.ZeroAddress, decimals: 18, isNative: true },
      { value: "USDC", address: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831", decimals: 6 },
      { value: "USDT", address: "0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9", decimals: 6 },
      { value: "WETH", address: "0x82aF49447D8a07e3bd95BD0d56f35241523fBab1", decimals: 18 },
      { value: "WBTC", address: "0x2f2a2543B76A4166549F7aaB2e75Bef0aefC5B0f", decimals: 8 },
      { value: "ARB", address: "0x912CE59144191C1204E64559FE8253a0e49E6548", decimals: 18 },
    ],
  },
  optimism: {
    key: "optimism",
    chainId: 10,
    chainIdHex: "0xa",
    name: "OP Mainnet",
    rpcUrls: ["https://mainnet.optimism.io"],
    explorer: "https://optimistic.etherscan.io",
    tokens: [
      { value: "ETH", address: ethers.ZeroAddress, decimals: 18, isNative: true },
      { value: "USDC", address: "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85", decimals: 6 },
      { value: "USDT", address: "0x94b008aA00579c1307B0EF2c499aD98a8ce58e58", decimals: 6 },
      { value: "WETH", address: "0x4200000000000000000000000000000000000006", decimals: 18 },
      { value: "WBTC", address: "0x68f180fcCe6836688e9084f035309E29Bf0A2095", decimals: 8 },
      { value: "OP", address: "0x4200000000000000000000000000000000000042", decimals: 18 },
    ],
  },
};

const C = INK_MAINNET.contracts;
const readProvider = new ethers.JsonRpcProvider(INK_MAINNET.rpcUrls[0]);
const chainProviders = { ink: readProvider };
const TIER_NAMES = ["Standard", "Pro Bot", "Whale"];

const MCP_API_URL =
  window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1"
    ? "https://agentflow-ink.vercel.app/api/mcp"
    : "/api/mcp";

const ABIS = {
  ERC20: ["function balanceOf(address) view returns (uint256)"],
  ACCOUNT: ["function isModuleInstalled(uint256,address,bytes) view returns (bool)"],
  FACTORY: [
    "function getAddress(bytes32,address,bytes) view returns (address)",
    "function createAccount(bytes32,address,bytes,tuple(uint256 moduleTypeId,address module,bytes initData)[]) returns (address)",
  ],
  HOOK: [
    "function whitelistEnabled(address) view returns (bool)",
    "function getRemainingAllowance(address,address) view returns (uint256)",
    "function getTokenLimit(address,address) view returns (tuple(uint256 limit,uint256 spent,uint48 periodDuration,uint48 periodStart,bool enabled))",
  ],
  TIER: [
    "function accountVolume(address) view returns (uint256)",
    "function getAccountTier(address) view returns (uint256 tierIndex, tuple(uint256 minVolume,uint16 swapFeeBps,uint16 vaultFeeBps,uint16 liquidityFeeBps) tier)",
    "function getTiers() view returns (tuple(uint256 minVolume,uint16 swapFeeBps,uint16 vaultFeeBps,uint16 liquidityFeeBps)[])",
  ],
};

let activeChainKey = "ink";
let slippageBps = 50;
let walletSigner = null;
let walletAddress = null;
let currentPayRawBalance = 0n;
let currentQuote = null;
let quoteTimer = null;
let quoteSeq = 0;

const $ = (id) => document.getElementById(id);

function shortAddr(a) {
  return a ? `${a.slice(0, 6)}...${a.slice(-4)}` : "";
}

function showToast(html, type = "") {
  const el = $("statusBanner");
  el.className = `toast ${type}`;
  el.innerHTML = html;
}

function hideToast() {
  $("statusBanner").className = "toast hidden";
}

function getChainProvider(key) {
  if (!chainProviders[key]) {
    chainProviders[key] = new ethers.JsonRpcProvider(SWAP_CHAINS[key].rpcUrls[0]);
  }
  return chainProviders[key];
}

function getChain() {
  return SWAP_CHAINS[activeChainKey] || SWAP_CHAINS.ink;
}

function applyTokenBadge(elId, symbol) {
  const st = TOKEN_STYLES[symbol] || { glyph: symbol.slice(0, 1), bg: "#475569" };
  const el = $(elId);
  el.textContent = st.glyph;
  el.style.background = st.bg;
}

function populateTokenDropdowns() {
  const cfg = getChain();
  const opts = cfg.tokens.map((t) => `<option value="${t.value}">${t.value}</option>`).join("");
  $("swapTokenIn").innerHTML = opts;
  $("swapTokenOut").innerHTML = opts;
  $("swapTokenIn").value = "USDC";
  $("swapTokenOut").value = "ETH";
  applyTokenBadge("badgeIn", "USDC");
  applyTokenBadge("badgeOut", "ETH");
  $("sellChainHint").textContent = `on ${cfg.name}`;
}

function updateSwapCta() {
  const btn = $("btnExecuteSwap");
  const amt = ($("swapAmountIn").value || "").trim();
  const tIn = $("swapTokenIn").value;
  const tOut = $("swapTokenOut").value;

  if (!walletAddress) {
    btn.disabled = false;
    btn.textContent = "Connect Wallet";
    return;
  }
  if (!amt || Number(amt) <= 0) {
    btn.disabled = true;
    btn.textContent = "Enter an amount";
    return;
  }
  if (tIn === tOut) {
    btn.disabled = true;
    btn.textContent = "Select two different tokens";
    return;
  }
  btn.disabled = false;
  btn.textContent = `Swap ${tIn} for ${tOut}`;
}

async function ensureNetwork(cfg) {
  if (!window.ethereum) throw new Error("No Web3 wallet detected. Please install MetaMask or Rabby.");
  try {
    await window.ethereum.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: cfg.chainIdHex }],
    });
  } catch (err) {
    if (err?.code === 4902) {
      await window.ethereum.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: cfg.chainIdHex,
            chainName: cfg.name,
            nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
            rpcUrls: cfg.rpcUrls,
            blockExplorerUrls: [cfg.explorer],
          },
        ],
      });
    } else {
      throw err;
    }
  }
}

async function connectWallet() {
  try {
    if (!window.ethereum) {
      showToast("No Web3 wallet detected. Live quotes still work in read-only mode.", "err");
      return;
    }
    const cfg = getChain();
    await ensureNetwork(cfg);
    const bp = new ethers.BrowserProvider(window.ethereum);
    walletSigner = await bp.getSigner();
    walletAddress = await walletSigner.getAddress();
    const wBtn = $("btnConnectWallet");
    wBtn.textContent = shortAddr(walletAddress);
    wBtn.classList.add("connected");
    hideToast();
    updateSwapCta();
    await updatePayBalance();
  } catch (err) {
    showToast(err.shortMessage || err.message, "err");
  }
}

async function updatePayBalance() {
  const el = $("swapPayBal");
  if (!walletAddress) {
    currentPayRawBalance = 0n;
    el.textContent = "Balance: —";
    return;
  }
  const cfg = getChain();
  const sym = $("swapTokenIn").value;
  const tok = cfg.tokens.find((t) => t.value === sym);
  if (!tok) return;
  try {
    const prov = getChainProvider(cfg.key);
    const raw = tok.isNative
      ? await prov.getBalance(walletAddress)
      : await new ethers.Contract(tok.address, ABIS.ERC20, prov).balanceOf(walletAddress);
    currentPayRawBalance = raw;
    const num = Number(ethers.formatUnits(raw, tok.decimals));
    el.textContent = `Balance: ${tok.decimals >= 8 ? num.toFixed(5) : num.toFixed(2)}`;
  } catch {
    el.textContent = "Balance: —";
  }
}

async function callMcp(toolName, args) {
  const res = await fetch(MCP_API_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: Date.now(),
      method: "tools/call",
      params: { name: toolName, arguments: args },
    }),
  });
  const json = await res.json();
  if (json.error) throw new Error(json.error.message || "Quote unavailable");
  return JSON.parse(json.result.content[0].text);
}

async function refreshQuote() {
  const cfg = getChain();
  const tIn = $("swapTokenIn").value;
  const tOut = $("swapTokenOut").value;
  const amt = ($("swapAmountIn").value || "").trim();

  applyTokenBadge("badgeIn", tIn);
  applyTokenBadge("badgeOut", tOut);
  updateSwapCta();

  if (!amt || Number(amt) <= 0 || tIn === tOut) {
    currentQuote = null;
    $("qOutBig").textContent = "0";
    $("qOutBig").classList.add("loading");
    $("sellUsdText").textContent = "$0.00";
    $("buyUsdText").textContent = "$0.00";
    $("qSaveTag").textContent = "";
    $("qRouteMini").textContent = "Best route";
    $("qRateSummary").textContent = tIn === tOut ? "Select two different tokens" : "Enter an amount";
    return;
  }

  const mySeq = ++quoteSeq;
  $("qOutBig").textContent = "...";
  $("qOutBig").classList.add("loading");
  $("qRateSummary").textContent = `Finding best ${cfg.name} route...`;

  try {
    const q = await callMcp("agentflow_quote_dex_swap", {
      chain: cfg.key,
      tokenIn: tIn,
      tokenOut: tOut,
      amountIn: amt,
      account: walletAddress || undefined,
    });
    if (mySeq !== quoteSeq) return;
    currentQuote = q;

    const outNum = Number(q.tokenOut.amount);
    const outFmt = outNum >= 100 ? outNum.toFixed(2) : outNum >= 1 ? outNum.toFixed(4) : outNum.toFixed(6);
    const routes = (q.dexRoutes || []).slice(0, 2).join(" + ") || cfg.name;

    $("qOutBig").textContent = outFmt;
    $("qOutBig").classList.remove("loading");
    $("sellUsdText").textContent = `$${q.tokenIn.usd.toFixed(2)}`;
    $("buyUsdText").textContent = `$${q.tokenOut.usd.toFixed(2)}`;
    $("qSaveTag").textContent = `Save $${q.agentflowFee.savingsVsMetaMaskUsd.toFixed(2)} vs MetaMask`;
    $("qRouteMini").textContent = `via ${routes}`;
    $("qRateSummary").textContent = q.effectiveRate;
    $("qAccordionArrow").textContent = `${q.agentflowFee.feePercent} fee ▾`;
    $("qRate").textContent = q.effectiveRate;
    $("qRoutes").textContent = (q.dexRoutes || []).join(" + ") || cfg.name;
    $("qSlipDisplay").textContent = `${(slippageBps / 100).toFixed(2)}%`;
    $("qFee").textContent = `${q.agentflowFee.feePercent} ($${q.agentflowFee.feeUsd.toFixed(4)})`;
    $("qSavings").textContent = `+$${q.agentflowFee.savingsVsMetaMaskUsd.toFixed(2)}`;
  } catch (err) {
    if (mySeq !== quoteSeq) return;
    currentQuote = null;
    $("qOutBig").textContent = "—";
    $("qOutBig").classList.add("loading");
    $("qRateSummary").textContent = err.message;
    $("qSaveTag").textContent = "";
  }
}

async function handleSwapClick() {
  if (!walletAddress) {
    await connectWallet();
    return;
  }
  const btn = $("btnExecuteSwap");
  const cfg = getChain();
  const tIn = $("swapTokenIn").value;
  const tOut = $("swapTokenOut").value;
  const amt = $("swapAmountIn").value.trim();

  try {
    btn.disabled = true;
    btn.textContent = `Switching to ${cfg.name}...`;
    await ensureNetwork(cfg);

    const bp = new ethers.BrowserProvider(window.ethereum);
    const signer = await bp.getSigner();
    walletSigner = signer;
    walletAddress = await signer.getAddress();

    btn.textContent = "Building optimal route...";
    const built = await callMcp("agentflow_build_swap_tx", {
      chain: cfg.key,
      tokenIn: tIn,
      tokenOut: tOut,
      amountIn: amt,
      sender: walletAddress,
      recipient: walletAddress,
      slippageBps,
    });

    const swapStep = built.transactions.find((t) => t.action === "swap");
    const router = swapStep.to;
    const amountRaw = BigInt(built.tokenIn.amountRaw);
    const txValue = BigInt(swapStep.value || "0");
    const prov = getChainProvider(cfg.key);

    if (built.tokenIn.isNative) {
      const bal = await prov.getBalance(walletAddress);
      if (bal < amountRaw) throw new Error(`Insufficient ETH balance on ${cfg.name}.`);
    } else {
      const erc20 = new ethers.Contract(
        built.tokenIn.address,
        [
          "function balanceOf(address) view returns (uint256)",
          "function allowance(address,address) view returns (uint256)",
          "function approve(address,uint256) returns (bool)",
        ],
        signer
      );
      const bal = await erc20.balanceOf(walletAddress);
      if (bal < amountRaw) throw new Error(`Insufficient ${built.tokenIn.symbol} balance on ${cfg.name}.`);

      const allowance = await erc20.allowance(walletAddress, router);
      if (allowance < amountRaw) {
        btn.textContent = `Approve ${built.tokenIn.symbol} in wallet...`;
        const appTx = await erc20.approve(router, amountRaw);
        await appTx.wait(1);
      }
    }

    btn.textContent = "Confirm swap in wallet...";
    const tx = await signer.sendTransaction({
      to: router,
      data: swapStep.data,
      value: txValue,
    });
    btn.textContent = "Confirming on-chain...";
    await tx.wait(1);

    showToast(
      `Swap confirmed on ${cfg.name}! <a href="${cfg.explorer}/tx/${tx.hash}" target="_blank" rel="noreferrer">View Transaction ↗</a>`,
      "ok"
    );
    await Promise.all([updatePayBalance(), refreshQuote()]);
  } catch (err) {
    showToast(err.shortMessage || err.message, "err");
  } finally {
    updateSwapCta();
  }
}

/* ==================== SMART ACCOUNTS (INK ERC-7579) ==================== */
async function syncLiveInkTelemetry() {
  try {
    const [blk, feeData] = await Promise.all([
      readProvider.getBlockNumber(),
      readProvider.getFeeData(),
    ]);
    const gwei = feeData.gasPrice ? Number(ethers.formatUnits(feeData.gasPrice, "gwei")).toFixed(4) : "—";
    $("liveBlockText").textContent = `Ink #${blk.toLocaleString("en-US")} · ${gwei} gwei`;
  } catch {
    $("liveBlockText").textContent = "Ink · Live";
  }
}

async function inspectSmartAccount() {
  const account = $("accountInput").value.trim();
  if (!ethers.isAddress(account)) return;
  $("linkAccountExplorer").href = `${INK_MAINNET.explorer}/address/${account}`;

  try {
    const usdcNative = new ethers.Contract(INK_MAINNET.usdcNative, ABIS.ERC20, readProvider);
    const usdcE = new ethers.Contract(INK_MAINNET.usdcE, ABIS.ERC20, readProvider);
    const hook = new ethers.Contract(C.SpendingLimitHook, ABIS.HOOK, readProvider);
    const tier = new ethers.Contract(C.AgentFlowFeeTierManager, ABIS.TIER, readProvider);
    const acct = new ethers.Contract(account, ABIS.ACCOUNT, readProvider);

    const [ethBal, uNat, uBr, remLimit, limitState, wlOn, acctTier, allTiers, code] = await Promise.all([
      readProvider.getBalance(account),
      usdcNative.balanceOf(account).catch(() => 0n),
      usdcE.balanceOf(account).catch(() => 0n),
      hook.getRemainingAllowance(account, INK_MAINNET.usdcE),
      hook.getTokenLimit(account, INK_MAINNET.usdcE),
      hook.whitelistEnabled(account),
      tier.getAccountTier(account),
      tier.getTiers(),
      readProvider.getCode(account),
    ]);

    const totalUsdc = Number(ethers.formatUnits(uNat + uBr, 6));
    $("acctBalVal").textContent = `${totalUsdc.toFixed(2)} USDC · ${Number(ethers.formatEther(ethBal)).toFixed(4)} ETH`;
    $("acctLimitVal").textContent = limitState.enabled
      ? `${Number(ethers.formatUnits(remLimit, 6)).toLocaleString("en-US")} USDC.e (${wlOn ? "WL ON" : "WL OFF"})`
      : "Unlimited";

    const tIdx = Number(acctTier.tierIndex);
    $("acctTierVal").textContent = `${TIER_NAMES[tIdx] || `Tier ${tIdx}`} (${(Number(acctTier.tier.swapFeeBps) / 100).toFixed(2)}%)`;

    if (code.length > 2) {
      const checks = await Promise.all([
        acct.isModuleInstalled(1, C.ECDSAValidator, "0x").catch(() => false),
        acct.isModuleInstalled(1, C.SmartSessionsValidator, "0x").catch(() => false),
        acct.isModuleInstalled(2, C.LiquidityGasExecutor, "0x").catch(() => false),
        acct.isModuleInstalled(2, C.AgentDeFiExecutor, "0x").catch(() => false),
        acct.isModuleInstalled(4, C.SpendingLimitHook, "0x").catch(() => false),
      ]);
      const labels = ["ECDSA", "SmartSessions", "LiquidityExec", "DeFiExec", "SpendingHook"];
      $("modulePills").innerHTML = labels
        .map((l, i) => `<span class="chip ${checks[i] ? "on" : ""}">${checks[i] ? "✓" : "○"} ${l}</span>`)
        .join("");
    } else {
      $("modulePills").innerHTML = `<span class="chip">EOA / Not yet deployed as ERC-7579</span>`;
    }

    $("tierTableBody").innerHTML = allTiers
      .map((row, i) => {
        const minUsd = Number(ethers.formatUnits(row.minVolume, 6)).toLocaleString("en-US");
        return `<tr>
          <td><strong>${TIER_NAMES[i] || `Tier ${i}`}${i === tIdx ? " ★" : ""}</strong></td>
          <td class="mono">$${minUsd}+</td>
          <td class="mono">${(Number(row.swapFeeBps) / 100).toFixed(2)}%</td>
          <td class="mono">${(Number(row.liquidityFeeBps) / 100).toFixed(2)}%</td>
        </tr>`;
      })
      .join("");
  } catch (err) {
    showToast(`Account read error: ${err.message}`, "err");
  }
}

async function createSmartAccount() {
  try {
    if (!walletSigner) await connectWallet();
    if (!walletSigner) return;
    await ensureNetwork(SWAP_CHAINS.ink);
    const bp = new ethers.BrowserProvider(window.ethereum);
    const signer = await bp.getSigner();
    const addr = await signer.getAddress();

    const opInput = $("createOperator").value.trim();
    const operator = opInput && ethers.isAddress(opInput) ? opInput : addr;
    const dailyLimit = $("createDailyLimit").value || "10000";
    const saltStr = $("createSalt").value.trim() || `agentflow-${Date.now()}`;
    const wlEnabled = $("createWhitelist").checked;

    const salt = ethers.id(saltStr);
    const sessionSalt = ethers.id(`sess-${Date.now()}`);
    const ephemeralSessionKey = ethers.Wallet.createRandom().address;
    const latestBlock = await readProvider.getBlock("latest");
    const now = latestBlock.timestamp;

    const coder = ethers.AbiCoder.defaultAbiCoder();
    const ecdsaInit = ethers.solidityPacked(["address"], [addr]);
    const sessionsInit = coder.encode(
      [
        "tuple(address sessionKey, bytes32 salt, uint64 maxTotalUses, uint48 validAfter, uint48 validUntil, tuple(address target, bytes4 selector, uint64 maxUses, uint256 valueLimit)[] actions)[]",
      ],
      [
        [
          {
            sessionKey: ephemeralSessionKey,
            salt: sessionSalt,
            maxTotalUses: 50,
            validAfter: now,
            validUntil: now + 86_400,
            actions: [
              { target: INK_MAINNET.usdcE, selector: "0xa9059cbb", maxUses: 40, valueLimit: 0n },
              { target: INK_MAINNET.usdcE, selector: "0x095ea7b3", maxUses: 10, valueLimit: 0n },
            ],
          },
        ],
      ]
    );
    const liqInit = coder.encode(
      ["tuple(address operator, address superchainBridge, address paymaster, uint256 maxSingleBridgeAmount)"],
      [
        {
          operator,
          superchainBridge: INK_MAINNET.superchainBridge,
          paymaster: INK_MAINNET.inkPublicPaymaster,
          maxSingleBridgeAmount: ethers.parseUnits(dailyLimit, 6),
        },
      ]
    );
    const defiInit = coder.encode(["tuple(address operator, bool paused)"], [{ operator, paused: false }]);
    const hookInit = coder.encode(
      [
        "tuple(bool whitelistEnabled, address[] whitelistedTargets, address[] whitelistedRecipients, tuple(address token, uint256 limit, uint48 periodDuration)[] tokenLimits)",
      ],
      [
        {
          whitelistEnabled: wlEnabled,
          whitelistedTargets: [INK_MAINNET.usdcE, INK_MAINNET.superchainBridge],
          whitelistedRecipients: [
            C.AgentFlowRevenueVault,
            C.LiquidityGasExecutor,
            INK_MAINNET.inkPublicPaymaster,
          ],
          tokenLimits: [
            {
              token: INK_MAINNET.usdcE,
              limit: ethers.parseUnits(dailyLimit, 6),
              periodDuration: 86_400,
            },
          ],
        },
      ]
    );

    const factory = new ethers.Contract(C.AgentFlowAccountFactory, ABIS.FACTORY, signer);
    const predicted = await factory["getAddress(bytes32,address,bytes)"](salt, C.ECDSAValidator, ecdsaInit);

    showToast("Confirm ERC-7579 account deployment in your wallet...", "");
    const tx = await factory.createAccount(
      salt,
      C.ECDSAValidator,
      ecdsaInit,
      [
        { moduleTypeId: 1n, module: C.SmartSessionsValidator, initData: sessionsInit },
        { moduleTypeId: 2n, module: C.LiquidityGasExecutor, initData: liqInit },
        { moduleTypeId: 2n, module: C.AgentDeFiExecutor, initData: defiInit },
        { moduleTypeId: 4n, module: C.SpendingLimitHook, initData: hookInit },
      ],
      { gasLimit: 2_000_000 }
    );
    await tx.wait(1);

    $("accountInput").value = predicted;
    showToast(
      `Agent account deployed: <strong>${shortAddr(predicted)}</strong> · <a href="${INK_MAINNET.explorer}/tx/${tx.hash}" target="_blank" rel="noreferrer">Blockscout ↗</a>`,
      "ok"
    );
    await inspectSmartAccount();
  } catch (err) {
    showToast(err.shortMessage || err.message, "err");
  }
}

function renderContractsTable() {
  $("contractsTableBody").innerHTML = Object.entries(C)
    .map(
      ([name, addr]) => `<tr>
      <td><strong>${name}</strong></td>
      <td class="mono">${addr}</td>
      <td><a href="${INK_MAINNET.explorer}/address/${addr}#code" target="_blank" rel="noreferrer">Verified ↗</a></td>
    </tr>`
    )
    .join("");
}

/* ==================== EVENT WIRING ==================== */
document.querySelectorAll(".nav-tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".nav-tab").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".view-panel").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    $(btn.dataset.view).classList.add("active");
    hideToast();
  });
});

$("brandHome").addEventListener("click", (e) => {
  e.preventDefault();
  document.querySelector('.nav-tab[data-view="view-swap"]').click();
});

document.querySelectorAll(".chain-pill").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".chain-pill").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    activeChainKey = btn.dataset.chain;
    populateTokenDropdowns();
    updatePayBalance();
    refreshQuote();
  });
});

$("btnSettings").addEventListener("click", (e) => {
  e.stopPropagation();
  $("slippagePopover").classList.toggle("hidden");
});

document.addEventListener("click", (e) => {
  if (!$("slippagePopover").contains(e.target) && e.target !== $("btnSettings")) {
    $("slippagePopover").classList.add("hidden");
  }
});

document.querySelectorAll(".slip-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".slip-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    slippageBps = Number(btn.dataset.bps);
    const pct = `${(slippageBps / 100).toFixed(2)}%`;
    $("slippageLabel").textContent = pct;
    $("qSlipDisplay").textContent = pct;
    $("slippagePopover").classList.add("hidden");
  });
});

$("swapTokenIn").addEventListener("change", () => {
  updatePayBalance();
  refreshQuote();
});

$("swapTokenOut").addEventListener("change", refreshQuote);

$("swapAmountIn").addEventListener("input", () => {
  updateSwapCta();
  clearTimeout(quoteTimer);
  quoteTimer = setTimeout(refreshQuote, 320);
});

$("btnSwapFlip").addEventListener("click", () => {
  const a = $("swapTokenIn").value;
  const b = $("swapTokenOut").value;
  $("swapTokenIn").value = b;
  $("swapTokenOut").value = a;
  updatePayBalance();
  refreshQuote();
});

$("btnSwapMax").addEventListener("click", async () => {
  if (!walletAddress) {
    await connectWallet();
    return;
  }
  const cfg = getChain();
  const sym = $("swapTokenIn").value;
  const tok = cfg.tokens.find((t) => t.value === sym);
  if (!tok) return;
  const reserve = tok.isNative ? ethers.parseEther("0.0005") : 0n;
  const usable = currentPayRawBalance > reserve ? currentPayRawBalance - reserve : 0n;
  $("swapAmountIn").value = Number(ethers.formatUnits(usable, tok.decimals)).toFixed(
    tok.decimals >= 8 ? 6 : 4
  );
  refreshQuote();
});

$("btnToggleQuoteDetails").addEventListener("click", () => {
  $("quoteDetailsDrawer").classList.toggle("hidden");
});

$("btnConnectWallet").addEventListener("click", connectWallet);
$("btnExecuteSwap").addEventListener("click", handleSwapClick);
$("btnRefreshAccount").addEventListener("click", inspectSmartAccount);
$("btnUseMyWallet").addEventListener("click", async () => {
  if (!walletAddress) await connectWallet();
  if (walletAddress) {
    $("accountInput").value = walletAddress;
    await inspectSmartAccount();
  }
});
$("btnCreateAccount").addEventListener("click", createSmartAccount);
$("btnCopyMcp").addEventListener("click", async () => {
  await navigator.clipboard.writeText($("mcpConfigBlock").textContent);
  showToast("Remote MCP JSON copied to clipboard!", "ok");
});

/* ==================== INIT ==================== */
populateTokenDropdowns();
renderContractsTable();
updateSwapCta();
syncLiveInkTelemetry();
refreshQuote();
inspectSmartAccount();
