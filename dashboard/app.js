import { ethers } from "https://cdn.jsdelivr.net/npm/ethers@6.13.5/+esm";

const INK_MAINNET = {
  chainId: 57073,
  chainIdHex: "0xdef1",
  name: "Ink",
  rpcUrls: [
    "https://rpc-gel.inkonchain.com",
    "https://rpc-qnd.inkonchain.com",
  ],
  explorer: "https://explorer.inkonchain.com",
  superchainBridge: "0x4200000000000000000000000000000000000028",
  inkPublicPaymaster: "0xFd1Ee688E0aC5905c28a0b99316E451beEc650d0",
  usdc: "0xF1815bd50389c46847f0Bda824eC8da914045D14", // Bridged USDC.e (SpendingLimitHook default)
  tokens: {
    ETH: { symbol: "ETH", address: ethers.ZeroAddress, decimals: 18, isNative: true },
    USDC: { symbol: "USDC", address: "0x2D270e6886d130D724215A266106e6832161EAEd", decimals: 6 },
    "USDC.e": { symbol: "USDC.e", address: "0xF1815bd50389c46847f0Bda824eC8da914045D14", decimals: 6 },
    USDT0: { symbol: "USD₮0", address: "0x0200C29006150606B650577BBE7B6248F58470c1", decimals: 6 },
    USDG: { symbol: "USDG", address: "0xe343167631d89B6Ffc58B88d6b7fB0228795491D", decimals: 6 },
    WETH: { symbol: "WETH", address: "0x4200000000000000000000000000000000000006", decimals: 18 },
    kBTC: { symbol: "kBTC", address: "0x73E0C0d45E048D25Fc26Fa3159b0aA04BfA4Db98", decimals: 8 },
  },
  contracts: {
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
  },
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
      { value: "ETH", label: "ETH (Native Ether — 1-Click)", address: ethers.ZeroAddress, decimals: 18, isNative: true },
      { value: "USDC", label: "USDC (Native Circle)", address: "0x2D270e6886d130D724215A266106e6832161EAEd", decimals: 6 },
      { value: "USDC.e", label: "USDC.e (Bridged)", address: "0xF1815bd50389c46847f0Bda824eC8da914045D14", decimals: 6 },
      { value: "USDT0", label: "USD₮0 (Tether Omnichain)", address: "0x0200C29006150606B650577BBE7B6248F58470c1", decimals: 6 },
      { value: "USDG", label: "USDG (Global Dollar)", address: "0xe343167631d89B6Ffc58B88d6b7fB0228795491D", decimals: 6 },
      { value: "WETH", label: "WETH (Wrapped Ether)", address: "0x4200000000000000000000000000000000000006", decimals: 18 },
      { value: "kBTC", label: "kBTC (Kraken Wrapped BTC)", address: "0x73E0C0d45E048D25Fc26Fa3159b0aA04BfA4Db98", decimals: 8 },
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
      { value: "ETH", label: "ETH (Native Ether — 1-Click)", address: ethers.ZeroAddress, decimals: 18, isNative: true },
      { value: "USDC", label: "USDC (Native Circle)", address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", decimals: 6 },
      { value: "USDT", label: "USDT (Bridged Tether)", address: "0xfde4C96c8593536E31F229EA8f37b2ADa2699bb2", decimals: 6 },
      { value: "WETH", label: "WETH (Wrapped Ether)", address: "0x4200000000000000000000000000000000000006", decimals: 18 },
      { value: "cbBTC", label: "cbBTC (Coinbase Wrapped BTC)", address: "0xcbB7C0000aB88B473b1f5aFd9ef808440eed33Bf", decimals: 8 },
      { value: "AERO", label: "AERO (Aerodrome)", address: "0x940181a94A35A4569E4529A3CDfB74e38FD98631", decimals: 18 },
    ],
  },
  arbitrum: {
    key: "arbitrum",
    chainId: 42161,
    chainIdHex: "0xa4b1",
    name: "Arbitrum One",
    rpcUrls: ["https://arb1.arbitrum.io/rpc"],
    explorer: "https://arbiscan.io",
    tokens: [
      { value: "ETH", label: "ETH (Native Ether — 1-Click)", address: ethers.ZeroAddress, decimals: 18, isNative: true },
      { value: "USDC", label: "USDC (Native Circle)", address: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831", decimals: 6 },
      { value: "USDT", label: "USDT (Tether USD)", address: "0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9", decimals: 6 },
      { value: "WETH", label: "WETH (Wrapped Ether)", address: "0x82aF49447D8a07e3bd95BD0d56f35241523fBab1", decimals: 18 },
      { value: "WBTC", label: "WBTC (Wrapped BTC)", address: "0x2f2a2543B76A4166549F7aaB2e75Bef0aefC5B0f", decimals: 8 },
      { value: "ARB", label: "ARB (Arbitrum)", address: "0x912CE59144191C1204E64559FE8253a0e49E6548", decimals: 18 },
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
      { value: "ETH", label: "ETH (Native Ether — 1-Click)", address: ethers.ZeroAddress, decimals: 18, isNative: true },
      { value: "USDC", label: "USDC (Native Circle)", address: "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85", decimals: 6 },
      { value: "USDT", label: "USDT (Tether USD)", address: "0x94b008aA00579c1307B0EF2c499aD98a8ce58e58", decimals: 6 },
      { value: "WETH", label: "WETH (Wrapped Ether)", address: "0x4200000000000000000000000000000000000006", decimals: 18 },
      { value: "WBTC", label: "WBTC (Wrapped BTC)", address: "0x68f180fcCe6836688e9084f035309E29Bf0A2095", decimals: 8 },
      { value: "OP", label: "OP (Optimism)", address: "0x4200000000000000000000000000000000000042", decimals: 18 },
    ],
  },
};

const chainProviders = {};
function getChainProvider(chainKey) {
  if (chainKey === "ink") return readProvider;
  if (!chainProviders[chainKey]) {
    chainProviders[chainKey] = new ethers.JsonRpcProvider(SWAP_CHAINS[chainKey].rpcUrls[0]);
  }
  return chainProviders[chainKey];
}

function getSelectedSwapChain() {
  const key = $("swapChain")?.value || "ink";
  return SWAP_CHAINS[key] || SWAP_CHAINS.ink;
}

function populateSwapTokenDropdowns() {
  const cfg = getSelectedSwapChain();
  const inEl = $("swapTokenIn");
  const outEl = $("swapTokenOut");
  if (!inEl || !outEl) return;
  const opts = cfg.tokens.map((t) => `<option value="${t.value}">${t.label}</option>`).join("");
  inEl.innerHTML = opts;
  outEl.innerHTML = opts;
  inEl.value = "USDC";
  outEl.value = "ETH";
}

async function ensureSwapChainNetwork(cfg) {
  if (!window.ethereum) throw new Error("MetaMask not detected.");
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

const C = INK_MAINNET.contracts;
const TOKEN_ADDR = INK_MAINNET.usdc;
const readProvider = new ethers.JsonRpcProvider(INK_MAINNET.rpcUrls[0]);
const TIER_NAMES = ["Tier 0 (Standard)", "Tier 1 (Pro Bot)", "Tier 2 (Whale)"];

const ABIS = {
  ERC20: [
    "function symbol() view returns (string)",
    "function decimals() view returns (uint8)",
    "function balanceOf(address) view returns (uint256)",
  ],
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
    "function getEffectiveFeeBps(address,uint8) view returns (uint16)",
    "function getAccountTier(address) view returns (uint256 tierIndex, tuple(uint256 minVolume,uint16 swapFeeBps,uint16 vaultFeeBps,uint16 liquidityFeeBps) tier)",
    "function getTiers() view returns (tuple(uint256 minVolume,uint16 swapFeeBps,uint16 vaultFeeBps,uint16 liquidityFeeBps)[])",
  ],
  VAULT: [
    "function pendingBalance(address) view returns (uint256)",
    "function totalRevenueByToken(address) view returns (uint256)",
    "function totalDistributedByToken(address) view returns (uint256)",
    "function getSplits() view returns (tuple(address recipient,uint16 shareBps)[])",
    "function distribute(address) returns (uint256)",
  ],
  LIQ: [
    "function accumulatedFees(address) view returns (uint256)",
    "function rebalanceLiquidity(address,address,address,uint256)",
    "function withdrawFees(address)",
  ],
  PM: ["function accumulatedFees(address) view returns (uint256)"],
  EIP7702: [
    "function getDelegatedImplementation(address) view returns (bool isDelegated, address implementation)",
  ],
};

let walletSigner = null;
let walletAddress = null;

const $ = (id) => document.getElementById(id);

function shortAddr(a) {
  return a ? `${a.slice(0, 6)}...${a.slice(-4)}` : "—";
}

function showBanner(html, type = "") {
  const el = $("statusBanner");
  el.className = `status-banner ${type}`;
  el.innerHTML = html;
}

async function ensureInkMainnetNetwork() {
  if (!window.ethereum) throw new Error("MetaMask not detected.");
  try {
    await window.ethereum.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: INK_MAINNET.chainIdHex }],
    });
  } catch (err) {
    if (err?.code === 4902) {
      await window.ethereum.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: INK_MAINNET.chainIdHex,
            chainName: INK_MAINNET.name,
            nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
            rpcUrls: INK_MAINNET.rpcUrls,
            blockExplorerUrls: [INK_MAINNET.explorer],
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
      showBanner(
        "MetaMask not detected. Read-only live Ink Mainnet telemetry still works without a wallet.",
        "err"
      );
      return;
    }
    await ensureInkMainnetNetwork();
    const browserProvider = new ethers.BrowserProvider(window.ethereum);
    walletSigner = await browserProvider.getSigner();
    walletAddress = await walletSigner.getAddress();
    $("btnConnectWallet").textContent = shortAddr(walletAddress);
    showBanner(`Wallet connected: <strong>${walletAddress}</strong> (Ink Mainnet)`, "ok");
    await updatePayTokenBalance();
  } catch (err) {
    showBanner(`Wallet error: ${err.message}`, "err");
  }
}

async function updatePayTokenBalance() {
  const el = $("swapPayBal");
  if (!el) return;
  const owner = walletAddress || $("accountInput").value.trim();
  if (!ethers.isAddress(owner)) {
    el.textContent = "";
    return;
  }
  const cfg = getSelectedSwapChain();
  const sym = $("swapTokenIn")?.value || "USDC";
  const tok = cfg.tokens.find((t) => t.value === sym);
  if (!tok) return;
  try {
    const prov = getChainProvider(cfg.key);
    const raw = tok.isNative
      ? await prov.getBalance(owner)
      : await new ethers.Contract(tok.address, ABIS.ERC20, prov).balanceOf(owner);
    const val = Number(ethers.formatUnits(raw, tok.decimals));
    const fmt = tok.decimals >= 8 ? val.toFixed(5) : val.toFixed(2);
    el.textContent = `Bal (${cfg.name}): ${fmt} ${tok.value}`;
  } catch {
    el.textContent = "";
  }
}

async function refreshAll() {
  const account = $("accountInput").value.trim();
  if (!ethers.isAddress(account)) {
    showBanner("Please enter a valid 0x EVM address.", "err");
    return;
  }

  $("linkAccountExplorer").href = `${INK_MAINNET.explorer}/address/${account}`;

  try {
    const token = new ethers.Contract(TOKEN_ADDR, ABIS.ERC20, readProvider);
    const nativeUsdc = new ethers.Contract(INK_MAINNET.tokens.USDC.address, ABIS.ERC20, readProvider);
    const hook = new ethers.Contract(C.SpendingLimitHook, ABIS.HOOK, readProvider);
    const tier = new ethers.Contract(C.AgentFlowFeeTierManager, ABIS.TIER, readProvider);
    const vault = new ethers.Contract(C.AgentFlowRevenueVault, ABIS.VAULT, readProvider);
    const liq = new ethers.Contract(C.LiquidityGasExecutor, ABIS.LIQ, readProvider);
    const pm = new ethers.Contract(C.InkPaymasterAdapter, ABIS.PM, readProvider);
    const helper7702 = new ethers.Contract(C.EIP7702DelegationHelper, ABIS.EIP7702, readProvider);
    const acct = new ethers.Contract(account, ABIS.ACCOUNT, readProvider);

    const [blockNum, feeData, ethBal, nativeUsdcBal, usdceBal, remLimit, limitState, wlOn, vol, acctTier] =
      await Promise.all([
        readProvider.getBlockNumber(),
        readProvider.getFeeData(),
        readProvider.getBalance(account),
        nativeUsdc.balanceOf(account).catch(() => 0n),
        token.balanceOf(account).catch(() => 0n),
        hook.getRemainingAllowance(account, TOKEN_ADDR),
        hook.getTokenLimit(account, TOKEN_ADDR),
        hook.whitelistEnabled(account),
        tier.accountVolume(account),
        tier.getAccountTier(account),
      ]);

    const revAssets = ["USDC", "USDC.e", "USDT0", "WETH", "ETH"];
    const [allTiers, revData, liqFee, pmUsdcFee, pmEthFee, splits, d7702, code] =
      await Promise.all([
        tier.getTiers(),
        Promise.all(
          revAssets.map(async (sym) => {
            const t = INK_MAINNET.tokens[sym];
            const [pend, dist] = await Promise.all([
              vault.pendingBalance(t.address).catch(() => 0n),
              vault.totalDistributedByToken(t.address).catch(() => 0n),
            ]);
            return { sym, decimals: t.decimals, pending: pend, distributed: dist };
          })
        ),
        liq.accumulatedFees(TOKEN_ADDR),
        pm.accumulatedFees(TOKEN_ADDR),
        pm.accumulatedFees(ethers.ZeroAddress),
        vault.getSplits(),
        helper7702.getDelegatedImplementation(account),
        readProvider.getCode(account),
      ]);

    const gwei = feeData.gasPrice ? Number(ethers.formatUnits(feeData.gasPrice, "gwei")).toFixed(4) : "—";
    $("liveBlockText").textContent = `Block #${blockNum.toLocaleString("en-US")} · ${gwei} gwei`;

    const totalUsdStable =
      Number(ethers.formatUnits(nativeUsdcBal, 6)) + Number(ethers.formatUnits(usdceBal, 6));
    $("kpiBalance").textContent = `${totalUsdStable.toLocaleString("en-US", { maximumFractionDigits: 2 })} USDC`;
    $("kpiEthBalance").textContent = `ETH: ${Number(ethers.formatEther(ethBal)).toFixed(5)} · USDC.e: ${Number(ethers.formatUnits(usdceBal, 6)).toFixed(2)}`;

    if (limitState.enabled) {
      const lim = Number(ethers.formatUnits(limitState.limit, 6));
      const rem = Number(ethers.formatUnits(remLimit, 6));
      const pct = lim > 0 ? Math.max(0, Math.min(100, (rem / lim) * 100)) : 0;
      $("kpiRemaining").textContent = `${rem.toLocaleString("en-US")} USDC.e`;
      $("kpiLimitBar").style.width = `${pct}%`;
      $("kpiLimitMeta").textContent = `Cap: ${lim.toLocaleString("en-US")} USDC.e · Whitelist: ${wlOn ? "ON" : "OFF"}`;
    } else {
      $("kpiRemaining").textContent = "UNLIMITED";
      $("kpiLimitBar").style.width = "100%";
      $("kpiLimitMeta").textContent = "No daily spending cap active on this address";
    }

    const tIdx = Number(acctTier.tierIndex);
    $("kpiTier").textContent = TIER_NAMES[tIdx] || `Tier ${tIdx}`;
    $("kpiTierMeta").textContent = `Volume: $${Number(ethers.formatUnits(vol, 6)).toLocaleString("en-US")} · Swap ${(Number(acctTier.tier.swapFeeBps) / 100).toFixed(2)}% · Liq ${(Number(acctTier.tier.liquidityFeeBps) / 100).toFixed(2)}%`;

    const stableRows = revData.filter((r) => ["USDC", "USDC.e", "USDT0"].includes(r.sym));
    const stablePendingUsd = stableRows.reduce(
      (sum, r) => sum + Number(ethers.formatUnits(r.pending, r.decimals)),
      0
    );
    const stableTotalUsd =
      stableRows.reduce(
        (sum, r) => sum + Number(ethers.formatUnits(r.pending + r.distributed, r.decimals)),
        0
      ) + Number(ethers.formatUnits(liqFee, 6));
    const ethRow = revData.find((r) => r.sym === "ETH");
    const wethRow = revData.find((r) => r.sym === "WETH");
    const ethTotalPend =
      Number(ethers.formatEther(ethRow?.pending || 0n)) +
      Number(ethers.formatEther(wethRow?.pending || 0n));

    $("kpiRevenue").textContent = `$${stableTotalUsd.toFixed(4)} USD`;
    $("kpiPendingRevenue").textContent = `Pending: $${stablePendingUsd.toFixed(4)} · ${ethTotalPend.toFixed(5)} ETH/WETH`;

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
        .map((l, i) => `<span class="pill ${checks[i] ? "on" : ""}">${checks[i] ? "✓" : "○"} ${l}</span>`)
        .join("");
    } else {
      $("modulePills").innerHTML = `<span class="pill">Counterfactual / EOA (not yet deployed)</span>`;
    }

    $("eip7702Status").textContent = d7702.isDelegated
      ? `Active Delegation -> ${d7702.implementation}`
      : "Standard ERC-7579 Proxy / Contract (no EIP-7702 delegation)";

    $("tierTableBody").innerHTML = allTiers
      .map((tierRow, i) => {
        const minUsd = Number(ethers.formatUnits(tierRow.minVolume, 6)).toLocaleString("en-US");
        const activeMark = i === tIdx ? " ★" : "";
        return `<tr>
          <td><strong>${TIER_NAMES[i] || `Tier ${i}`}${activeMark}</strong></td>
          <td class="mono">$${minUsd}+</td>
          <td class="mono">${(Number(tierRow.swapFeeBps) / 100).toFixed(2)}% (${tierRow.swapFeeBps} bps)</td>
          <td class="mono">${(Number(tierRow.liquidityFeeBps) / 100).toFixed(2)}% (${tierRow.liquidityFeeBps} bps)</td>
        </tr>`;
      })
      .join("");

    $("revTokensTableBody").innerHTML = revData
      .map((r) => {
        const dp = r.decimals >= 8 ? 6 : 4;
        const pFmt = Number(ethers.formatUnits(r.pending, r.decimals)).toFixed(dp);
        const dFmt = Number(ethers.formatUnits(r.distributed, r.decimals)).toFixed(dp);
        return `<tr>
          <td><strong>${r.sym}</strong></td>
          <td class="mono">${pFmt}</td>
          <td class="mono">${dFmt}</td>
        </tr>`;
      })
      .join("");
    $("revLiqPending").textContent = `${ethers.formatUnits(liqFee, 6)} USDC.e`;
    $("revPmPending").textContent = `${ethers.formatUnits(pmUsdcFee, 6)} USDC.e / ${ethers.formatEther(pmEthFee)} ETH`;

    const segClasses = ["seg-treasury", "seg-gas", "seg-ops"];
    $("splitBar").innerHTML = splits
      .map((s, i) => {
        const pct = (Number(s.shareBps) / 100).toFixed(0);
        const label = splits.length === 1 ? `${pct}% Protocol Treasury` : `${pct}% Split #${i + 1}`;
        return `<div class="split-seg ${segClasses[i % segClasses.length]}" style="width: ${pct}%">${label}</div>`;
      })
      .join("");

    $("splitsTableBody").innerHTML = splits
      .map(
        (s, i) => `<tr>
        <td>${splits.length === 1 ? "Protocol Treasury" : `Recipient #${i + 1}`}</td>
        <td class="mono"><a target="_blank" rel="noreferrer" href="${INK_MAINNET.explorer}/address/${s.recipient}">${shortAddr(s.recipient)} ↗</a></td>
        <td class="mono">${(Number(s.shareBps) / 100).toFixed(0)}%</td>
      </tr>`
      )
      .join("");

    await Promise.all([updateQuote(), updatePayTokenBalance()]);
  } catch (err) {
    showBanner(`RPC read error: ${err.message}`, "err");
  }
}

const MCP_API_URL =
  window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1"
    ? "https://agentflow-ink.vercel.app/api/mcp"
    : "/api/mcp";

async function callMcpTool(toolName, args) {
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
  if (json.error) throw new Error(json.error.message || "MCP quote failed");
  const text = json.result?.content?.[0]?.text;
  if (!text) throw new Error("Empty MCP response");
  return JSON.parse(text);
}

let quoteTimer = null;
async function updateQuote() {
  const cfg = getSelectedSwapChain();
  const tokenIn = $("swapTokenIn")?.value;
  const tokenOut = $("swapTokenOut")?.value;
  const amountIn = ($("swapAmountIn")?.value || "").trim();
  const account = $("accountInput").value.trim();

  if (!tokenIn || !tokenOut || !amountIn || Number(amountIn) <= 0) return;
  if (tokenIn === tokenOut) {
    $("qOut").textContent = "Select two different tokens";
    $("qRate").textContent = "—";
    $("qRoutes").textContent = "—";
    $("qFee").textContent = "—";
    $("qSavings").textContent = "—";
    return;
  }

  $("qOut").textContent = `Fetching live ${cfg.name} DEX quote...`;
  try {
    const q = await callMcpTool("agentflow_quote_dex_swap", {
      chain: cfg.key,
      tokenIn,
      tokenOut,
      amountIn,
      account: ethers.isAddress(account) ? account : undefined,
    });
    const outNum = Number(q.tokenOut.amount);
    const outStr = outNum >= 1 ? outNum.toFixed(4) : outNum.toFixed(6);
    $("qOut").textContent = `${outStr} ${q.tokenOut.symbol} (~$${q.tokenOut.usd.toFixed(2)})`;
    $("qRate").textContent = q.effectiveRate;
    $("qRoutes").textContent = (q.dexRoutes || []).join(" + ") || `${cfg.name} Aggregated`;
    $("qFee").textContent = `${q.agentflowFee.feePercent} ($${q.agentflowFee.feeUsd.toFixed(4)}) -> ${q.agentflowFee.feeReceiverLabel}`;
    $("qSavings").textContent = `+$${q.agentflowFee.savingsVsMetaMaskUsd.toFixed(2)} saved (10x+ cheaper)`;
  } catch (err) {
    $("qOut").textContent = `Quote error: ${err.message}`;
    $("qRoutes").textContent = "—";
  }
}

async function executeLiveSwap() {
  try {
    const cfg = getSelectedSwapChain();
    if (!window.ethereum) throw new Error("MetaMask not detected.");
    await ensureSwapChainNetwork(cfg);
    const browserProvider = new ethers.BrowserProvider(window.ethereum);
    const swapSigner = await browserProvider.getSigner();
    walletSigner = swapSigner;
    walletAddress = await swapSigner.getAddress();
    $("btnConnectWallet").textContent = shortAddr(walletAddress);

    const tokenIn = $("swapTokenIn").value;
    const tokenOut = $("swapTokenOut").value;
    const amountIn = $("swapAmountIn").value.trim();
    const slippageBps = Number($("swapSlippage").value || "50");

    if (tokenIn === tokenOut) throw new Error("Select two different tokens to swap.");
    if (!amountIn || Number(amountIn) <= 0) throw new Error("Enter a valid positive amount.");

    showBanner(`Building optimal ${cfg.name} multi-DEX route via AgentFlow MCP...`, "");
    const built = await callMcpTool("agentflow_build_swap_tx", {
      chain: cfg.key,
      tokenIn,
      tokenOut,
      amountIn,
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
      const ethBal = await prov.getBalance(walletAddress);
      if (ethBal < amountRaw) {
        throw new Error(`Insufficient Native ETH balance on ${cfg.name}.`);
      }
      showBanner(
        `1-Click Native ETH Swap (${cfg.name}): Awaiting MetaMask signature (${amountIn} ETH -> ${built.tokenOut.symbol})...`,
        ""
      );
    } else {
      const erc20 = new ethers.Contract(
        built.tokenIn.address,
        [
          "function balanceOf(address) view returns (uint256)",
          "function allowance(address,address) view returns (uint256)",
          "function approve(address,uint256) returns (bool)",
        ],
        swapSigner
      );

      const bal = await erc20.balanceOf(walletAddress);
      if (bal < amountRaw) {
        throw new Error(`Insufficient ${built.tokenIn.symbol} balance on ${cfg.name}.`);
      }

      const allowance = await erc20.allowance(walletAddress, router);
      if (allowance < amountRaw) {
        showBanner(`Step 1/2 (${cfg.name}): Awaiting MetaMask signature to approve ${amountIn} ${built.tokenIn.symbol}...`, "");
        const appTx = await erc20.approve(router, amountRaw);
        await appTx.wait(1);
      }

      showBanner(
        `Step 2/2 (${cfg.name}): Executing live swap (${amountIn} ${built.tokenIn.symbol} -> ${built.tokenOut.symbol})...`,
        ""
      );
    }

    const swapTx = await swapSigner.sendTransaction({
      to: router,
      data: swapStep.data,
      value: txValue,
    });
    await swapTx.wait(1);

    showBanner(
      `Swap confirmed on ${cfg.name}! <a target="_blank" href="${cfg.explorer}/tx/${swapTx.hash}">Explorer Tx ↗</a>`,
      "ok"
    );
    await Promise.all([refreshAll(), updatePayTokenBalance()]);
  } catch (err) {
    showBanner(`Swap error: ${err.shortMessage || err.message}`, "err");
  }
}

async function createLiveAccount() {
  try {
    if (!walletSigner) await connectWallet();
    if (!walletSigner) return;

    const opInput = $("createOperator").value.trim();
    const operator = opInput && ethers.isAddress(opInput) ? opInput : walletAddress;
    const dailyLimit = $("createDailyLimit").value || "10000";
    const saltStr = $("createSalt").value.trim() || `agentflow-ink-${Date.now()}`;
    const wlEnabled = $("createWhitelist").checked;

    const salt = ethers.id(saltStr);
    const sessionSalt = ethers.id(`sess-${Date.now()}`);
    const ephemeralSessionKey = ethers.Wallet.createRandom().address;
    const latestBlock = await readProvider.getBlock("latest");
    const now = latestBlock.timestamp;

    const coder = ethers.AbiCoder.defaultAbiCoder();
    const ecdsaInit = ethers.solidityPacked(["address"], [walletAddress]);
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
              { target: TOKEN_ADDR, selector: "0xa9059cbb", maxUses: 40, valueLimit: 0n },
              { target: TOKEN_ADDR, selector: "0x095ea7b3", maxUses: 10, valueLimit: 0n },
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
          whitelistedTargets: [TOKEN_ADDR, INK_MAINNET.superchainBridge],
          whitelistedRecipients: [
            C.AgentFlowRevenueVault,
            C.LiquidityGasExecutor,
            INK_MAINNET.inkPublicPaymaster,
          ],
          tokenLimits: [
            {
              token: TOKEN_ADDR,
              limit: ethers.parseUnits(dailyLimit, 6),
              periodDuration: 86_400,
            },
          ],
        },
      ]
    );

    const factory = new ethers.Contract(C.AgentFlowAccountFactory, ABIS.FACTORY, walletSigner);
    const predicted = await factory["getAddress(bytes32,address,bytes)"](
      salt,
      C.ECDSAValidator,
      ecdsaInit
    );

    showBanner("Awaiting wallet signature — deploying 4-module ERC-7579 agent account on Ink Mainnet...", "");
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
    showBanner(
      `Agent account deployed on Ink Mainnet: <strong>${predicted}</strong> · <a target="_blank" href="${INK_MAINNET.explorer}/tx/${tx.hash}">Blockscout Tx ↗</a>`,
      "ok"
    );
    await refreshAll();
  } catch (err) {
    showBanner(`Deployment error: ${err.shortMessage || err.message}`, "err");
  }
}

async function runLiveRebalance() {
  try {
    if (!walletSigner) await connectWallet();
    if (!walletSigner) return;

    const account = $("accountInput").value.trim();
    const dest = $("rebalanceDest").value.trim();
    const amount = $("rebalanceAmount").value.trim();
    if (!ethers.isAddress(dest)) throw new Error("Enter a valid destination 0x address.");

    const liq = new ethers.Contract(C.LiquidityGasExecutor, ABIS.LIQ, walletSigner);
    showBanner("Awaiting wallet signature — executing rebalanceLiquidity() on Ink Mainnet...", "");
    const tx = await liq.rebalanceLiquidity(
      account,
      TOKEN_ADDR,
      dest,
      ethers.parseUnits(amount, 6),
      { gasLimit: 500_000 }
    );
    await tx.wait(1);
    showBanner(
      `Rebalance confirmed! <a target="_blank" href="${INK_MAINNET.explorer}/tx/${tx.hash}">Blockscout Tx ↗</a>`,
      "ok"
    );
    await refreshAll();
  } catch (err) {
    showBanner(`Execution error: ${err.shortMessage || err.message}`, "err");
  }
}

async function sweepExecutorFees() {
  try {
    if (!walletSigner) await connectWallet();
    if (!walletSigner) return;
    const liq = new ethers.Contract(C.LiquidityGasExecutor, ABIS.LIQ, walletSigner);
    showBanner("Awaiting wallet signature — sweeping Executor fees to RevenueVault...", "");
    const tx = await liq.withdrawFees(TOKEN_ADDR, { gasLimit: 180_000 });
    await tx.wait(1);
    showBanner(
      `Fees swept to RevenueVault! <a target="_blank" href="${INK_MAINNET.explorer}/tx/${tx.hash}">Blockscout Tx ↗</a>`,
      "ok"
    );
    await refreshAll();
  } catch (err) {
    showBanner(`Sweep error: ${err.shortMessage || err.message}`, "err");
  }
}

async function distributeRevenue() {
  try {
    if (!walletSigner) await connectWallet();
    if (!walletSigner) return;
    const sym = $("distributeTokenSelect")?.value || "USDC";
    const tok = INK_MAINNET.tokens[sym] || INK_MAINNET.tokens.USDC;
    const vault = new ethers.Contract(C.AgentFlowRevenueVault, ABIS.VAULT, walletSigner);
    showBanner(`Awaiting wallet signature — distributing ${tok.symbol} from RevenueVault to Protocol Treasury...`, "");
    const tx = await vault.distribute(tok.address, { gasLimit: 250_000 });
    await tx.wait(1);
    showBanner(
      `${tok.symbol} revenue distributed to Treasury! <a target="_blank" href="${INK_MAINNET.explorer}/tx/${tx.hash}">Blockscout Tx ↗</a>`,
      "ok"
    );
    await refreshAll();
  } catch (err) {
    showBanner(`Distribution error: ${err.shortMessage || err.message}`, "err");
  }
}

function renderContractsTable() {
  $("contractsTableBody").innerHTML = Object.entries(C)
    .map(
      ([name, addr]) => `<tr>
      <td><strong>${name}</strong></td>
      <td class="mono">${addr}</td>
      <td><a target="_blank" rel="noreferrer" href="${INK_MAINNET.explorer}/address/${addr}#code">✓ Verified Source ↗</a></td>
    </tr>`
    )
    .join("");
}

document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    $(btn.dataset.tab).classList.add("active");
  });
});

$("btnConnectWallet").addEventListener("click", connectWallet);
$("btnSwitchInk").addEventListener("click", async () => {
  try {
    await ensureInkMainnetNetwork();
    showBanner("MetaMask switched to Ink Mainnet (57073).", "ok");
  } catch (e) {
    showBanner(`Network switch error: ${e.message}`, "err");
  }
});
$("btnRefresh").addEventListener("click", refreshAll);
$("btnUseMyWallet").addEventListener("click", async () => {
  if (!walletAddress) await connectWallet();
  if (walletAddress) {
    $("accountInput").value = walletAddress;
    await refreshAll();
  }
});
$("swapChain").addEventListener("change", () => {
  populateSwapTokenDropdowns();
  updatePayTokenBalance();
  updateQuote();
});
$("swapTokenIn").addEventListener("change", () => {
  updatePayTokenBalance();
  updateQuote();
});
$("swapTokenOut").addEventListener("change", updateQuote);
$("swapAmountIn").addEventListener("input", () => {
  clearTimeout(quoteTimer);
  quoteTimer = setTimeout(updateQuote, 350);
});
$("btnSwapFlip").addEventListener("click", () => {
  const a = $("swapTokenIn").value;
  const b = $("swapTokenOut").value;
  $("swapTokenIn").value = b;
  $("swapTokenOut").value = a;
  updatePayTokenBalance();
  updateQuote();
});
$("btnSwapMax").addEventListener("click", async () => {
  const owner = walletAddress || $("accountInput").value.trim();
  if (!ethers.isAddress(owner)) return;
  const cfg = getSelectedSwapChain();
  const sym = $("swapTokenIn").value;
  const tok = cfg.tokens.find((t) => t.value === sym);
  if (!tok) return;
  try {
    const prov = getChainProvider(cfg.key);
    const raw = tok.isNative
      ? await prov.getBalance(owner)
      : await new ethers.Contract(tok.address, ABIS.ERC20, prov).balanceOf(owner);
    const gasReserve = tok.isNative ? ethers.parseEther("0.0005") : 0n;
    const usable = raw > gasReserve ? raw - gasReserve : 0n;
    $("swapAmountIn").value = Number(ethers.formatUnits(usable, tok.decimals)).toFixed(
      tok.decimals >= 8 ? 6 : 4
    );
    updateQuote();
  } catch {}
});
$("btnRefreshQuote").addEventListener("click", updateQuote);
$("btnExecuteSwap").addEventListener("click", executeLiveSwap);
$("btnCreateAccount").addEventListener("click", createLiveAccount);
$("btnRebalance").addEventListener("click", runLiveRebalance);
$("btnSweepExecutor").addEventListener("click", sweepExecutorFees);
$("btnDistributeVault").addEventListener("click", distributeRevenue);
$("btnCopyMcp").addEventListener("click", async () => {
  await navigator.clipboard.writeText($("mcpConfigBlock").textContent);
  showBanner("MCP Server JSON copied to clipboard!", "ok");
});

populateSwapTokenDropdowns();
renderContractsTable();
refreshAll();
