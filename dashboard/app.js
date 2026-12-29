import { ethers } from "https://cdn.jsdelivr.net/npm/ethers@6.13.5/+esm";

const INK_SEPOLIA = {
  chainId: 763373,
  chainIdHex: "0xba5ed",
  name: "Ink Sepolia",
  rpcUrls: [
    "https://rpc-gel-sepolia.inkonchain.com",
    "https://rpc-qnd-sepolia.inkonchain.com",
  ],
  explorer: "https://explorer-sepolia.inkonchain.com",
  superchainBridge: "0x4200000000000000000000000000000000000028",
  contracts: {
    AgentFlowRevenueVault: "0x7f77ae0000A93180289D3b7B7cae081416c8619c",
    AgentFlowFeeTierManager: "0xB0054E234951be7E81e9c54f69DF49a84F01553B",
    AgentFlowAccountImplementation: "0x59E2040ac2D188d04eAf45eFc961955c9c72A73D",
    AgentFlowAccountFactory: "0x1e232f3346f85A183b74c8b1faBfD443CF1B5f47",
    ECDSAValidator: "0xDDD8078FABb924aB4C88D79Da562F606c7dE099A",
    SmartSessionsValidator: "0x29e7e97D1632D58ADEdC7de15ADD5a49A811264c",
    LiquidityGasExecutor: "0x65795a09589EA45FF9E775349736cBF31D841D7f",
    AgentDeFiExecutor: "0x1B68a8e8B8B27bCE39f4900365B94A2a4b674bAC",
    AgentCallbackFallback: "0x57Ec832faEF4235100E5CB3E6784bcB7a3Aa77f7",
    SpendingLimitHook: "0xaebcf68393e46D931520E5130D29777b1532a224",
    InkPaymasterAdapter: "0x34d71457f84AdD255C676c379749E13706fa50F0",
    EIP7702DelegationHelper: "0x1Af859425E6643005C20574E25bC4E4f3A689bd5",
    AgentFlowSuperchainERC20: "0x4013a20033Ca41AD121AbaE1fB59209c249f95A5",
  },
};

const C = INK_SEPOLIA.contracts;
const readProvider = new ethers.JsonRpcProvider(INK_SEPOLIA.rpcUrls[0]);
const TIER_NAMES = ["Tier 0 (Standard)", "Tier 1 (Pro Bot)", "Tier 2 (Whale)"];
const SPLIT_ROLES = ["Protocol Treasury", "Gas Sponsor Reserve", "Operations / Dev"];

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

async function ensureInkSepoliaNetwork() {
  if (!window.ethereum) throw new Error("MetaMask not detected.");
  try {
    await window.ethereum.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: INK_SEPOLIA.chainIdHex }],
    });
  } catch (err) {
    if (err?.code === 4902) {
      await window.ethereum.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: INK_SEPOLIA.chainIdHex,
            chainName: INK_SEPOLIA.name,
            nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
            rpcUrls: INK_SEPOLIA.rpcUrls,
            blockExplorerUrls: [INK_SEPOLIA.explorer],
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
        "MetaMask not detected. Read-only live Ink Sepolia telemetry still works without a wallet.",
        "err"
      );
      return;
    }
    await ensureInkSepoliaNetwork();
    const browserProvider = new ethers.BrowserProvider(window.ethereum);
    walletSigner = await browserProvider.getSigner();
    walletAddress = await walletSigner.getAddress();
    $("btnConnectWallet").textContent = shortAddr(walletAddress);
    showBanner(`Wallet connected: <strong>${walletAddress}</strong> (Ink Sepolia)`, "ok");
  } catch (err) {
    showBanner(`Wallet error: ${err.message}`, "err");
  }
}

async function refreshAll() {
  const account = $("accountInput").value.trim();
  if (!ethers.isAddress(account)) {
    showBanner("Please enter a valid 0x EVM address.", "err");
    return;
  }

  $("linkAccountExplorer").href = `${INK_SEPOLIA.explorer}/address/${account}`;

  try {
    const token = new ethers.Contract(C.AgentFlowSuperchainERC20, ABIS.ERC20, readProvider);
    const hook = new ethers.Contract(C.SpendingLimitHook, ABIS.HOOK, readProvider);
    const tier = new ethers.Contract(C.AgentFlowFeeTierManager, ABIS.TIER, readProvider);
    const vault = new ethers.Contract(C.AgentFlowRevenueVault, ABIS.VAULT, readProvider);
    const liq = new ethers.Contract(C.LiquidityGasExecutor, ABIS.LIQ, readProvider);
    const pm = new ethers.Contract(C.InkPaymasterAdapter, ABIS.PM, readProvider);
    const helper7702 = new ethers.Contract(C.EIP7702DelegationHelper, ABIS.EIP7702, readProvider);
    const acct = new ethers.Contract(account, ABIS.ACCOUNT, readProvider);

    const [blockNum, feeData, ethBal, afBal, remLimit, limitState, wlOn, vol, acctTier] =
      await Promise.all([
        readProvider.getBlockNumber(),
        readProvider.getFeeData(),
        readProvider.getBalance(account),
        token.balanceOf(account),
        hook.getRemainingAllowance(account, C.AgentFlowSuperchainERC20),
        hook.getTokenLimit(account, C.AgentFlowSuperchainERC20),
        hook.whitelistEnabled(account),
        tier.accountVolume(account),
        tier.getAccountTier(account),
      ]);

    const [allTiers, vPending, vDist, liqFee, pmAfFee, pmEthFee, splits, d7702, code] =
      await Promise.all([
        tier.getTiers(),
        vault.pendingBalance(C.AgentFlowSuperchainERC20),
        vault.totalDistributedByToken(C.AgentFlowSuperchainERC20),
        liq.accumulatedFees(C.AgentFlowSuperchainERC20),
        pm.accumulatedFees(C.AgentFlowSuperchainERC20),
        pm.accumulatedFees(ethers.ZeroAddress),
        vault.getSplits(),
        helper7702.getDelegatedImplementation(account),
        readProvider.getCode(account),
      ]);

    const gwei = feeData.gasPrice ? Number(ethers.formatUnits(feeData.gasPrice, "gwei")).toFixed(4) : "—";
    $("liveBlockText").textContent = `Block #${blockNum.toLocaleString("en-US")} · ${gwei} gwei`;

    $("kpiBalance").textContent = `${Number(ethers.formatUnits(afBal, 6)).toLocaleString("en-US")} afUSD`;
    $("kpiEthBalance").textContent = `ETH: ${Number(ethers.formatEther(ethBal)).toFixed(5)} ETH`;

    if (limitState.enabled) {
      const lim = Number(ethers.formatUnits(limitState.limit, 6));
      const rem = Number(ethers.formatUnits(remLimit, 6));
      const pct = lim > 0 ? Math.max(0, Math.min(100, (rem / lim) * 100)) : 0;
      $("kpiRemaining").textContent = `${rem.toLocaleString("en-US")} afUSD`;
      $("kpiLimitBar").style.width = `${pct}%`;
      $("kpiLimitMeta").textContent = `Cap: ${lim.toLocaleString("en-US")} afUSD · Whitelist: ${wlOn ? "ON" : "OFF"}`;
    } else {
      $("kpiRemaining").textContent = "UNLIMITED";
      $("kpiLimitBar").style.width = "100%";
      $("kpiLimitMeta").textContent = "Daily spending limit disabled on this account";
    }

    const tIdx = Number(acctTier.tierIndex);
    $("kpiTier").textContent = TIER_NAMES[tIdx] || `Tier ${tIdx}`;
    $("kpiTierMeta").textContent = `Volume: $${Number(ethers.formatUnits(vol, 6)).toLocaleString("en-US")} · Swap ${(Number(acctTier.tier.swapFeeBps) / 100).toFixed(2)}% · Liq ${(Number(acctTier.tier.liquidityFeeBps) / 100).toFixed(2)}%`;

    const totalRev = Number(ethers.formatUnits(vDist + vPending + liqFee, 6));
    $("kpiRevenue").textContent = `${totalRev.toFixed(4)} afUSD`;
    $("kpiPendingRevenue").textContent = `Pending in Vault: ${Number(ethers.formatUnits(vPending, 6)).toFixed(4)} afUSD`;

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
      : "Standard ERC-7579 Proxy (no EIP-7702 delegation)";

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

    $("revVaultPending").textContent = `${ethers.formatUnits(vPending, 6)} afUSD`;
    $("revLiqPending").textContent = `${ethers.formatUnits(liqFee, 6)} afUSD`;
    $("revPmPending").textContent = `${ethers.formatUnits(pmAfFee, 6)} afUSD / ${ethers.formatEther(pmEthFee)} ETH`;
    $("revLifetimeDist").textContent = `${ethers.formatUnits(vDist, 6)} afUSD`;

    $("splitsTableBody").innerHTML = splits
      .map(
        (s, i) => `<tr>
        <td>${SPLIT_ROLES[i] || `Recipient #${i + 1}`}</td>
        <td class="mono"><a target="_blank" rel="noreferrer" href="${INK_SEPOLIA.explorer}/address/${s.recipient}">${shortAddr(s.recipient)} ↗</a></td>
        <td class="mono">${(Number(s.shareBps) / 100).toFixed(0)}%</td>
      </tr>`
      )
      .join("");

    await updateQuote();
  } catch (err) {
    showBanner(`RPC read error: ${err.message}`, "err");
  }
}

async function updateQuote() {
  const account = $("accountInput").value.trim();
  if (!ethers.isAddress(account)) return;
  const actionType = Number($("quoteAction").value);
  const amountVal = Number($("quoteAmount").value || "0");
  if (amountVal <= 0) return;

  const tier = new ethers.Contract(C.AgentFlowFeeTierManager, ABIS.TIER, readProvider);
  const bps = Number(await tier.getEffectiveFeeBps(account, actionType));
  const fee = (amountVal * bps) / 10_000;
  const net = amountVal - fee;
  const mmFee = (amountVal * 87.5) / 10_000;
  const saved = Math.max(0, mmFee - fee);

  $("qRate").textContent = `${(bps / 100).toFixed(2)}% (${bps} bps)`;
  $("qFee").textContent = `$${fee.toFixed(4)}`;
  $("qNet").textContent = `$${net.toFixed(4)}`;
  $("qSavings").textContent = `+$${saved.toFixed(2)} saved (10x+ cheaper)`;
}

async function createLiveAccount() {
  try {
    if (!walletSigner) await connectWallet();
    if (!walletSigner) return;

    const opInput = $("createOperator").value.trim();
    const operator = opInput && ethers.isAddress(opInput) ? opInput : walletAddress;
    const dailyLimit = $("createDailyLimit").value || "10000";
    const saltStr = $("createSalt").value.trim() || `agentflow-ui-${Date.now()}`;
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
              { target: C.AgentFlowSuperchainERC20, selector: "0xa9059cbb", maxUses: 40, valueLimit: 0n },
              { target: C.AgentFlowSuperchainERC20, selector: "0x095ea7b3", maxUses: 10, valueLimit: 0n },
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
          superchainBridge: INK_SEPOLIA.superchainBridge,
          paymaster: C.InkPaymasterAdapter,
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
          whitelistedTargets: [C.AgentFlowSuperchainERC20, INK_SEPOLIA.superchainBridge],
          whitelistedRecipients: [C.AgentFlowRevenueVault, C.LiquidityGasExecutor, C.InkPaymasterAdapter],
          tokenLimits: [
            {
              token: C.AgentFlowSuperchainERC20,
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

    showBanner("Awaiting wallet signature — deploying 4-module ERC-7579 agent account...", "");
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
      `Agent account deployed: <strong>${predicted}</strong> · <a target="_blank" href="${INK_SEPOLIA.explorer}/tx/${tx.hash}">Blockscout Tx ↗</a>`,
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
    showBanner("Awaiting wallet signature — executing rebalanceLiquidity()...", "");
    const tx = await liq.rebalanceLiquidity(
      account,
      C.AgentFlowSuperchainERC20,
      dest,
      ethers.parseUnits(amount, 6),
      { gasLimit: 500_000 }
    );
    await tx.wait(1);
    showBanner(
      `Rebalance confirmed! <a target="_blank" href="${INK_SEPOLIA.explorer}/tx/${tx.hash}">Blockscout Tx ↗</a>`,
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
    const tx = await liq.withdrawFees(C.AgentFlowSuperchainERC20, { gasLimit: 180_000 });
    await tx.wait(1);
    showBanner(
      `Fees swept to RevenueVault! <a target="_blank" href="${INK_SEPOLIA.explorer}/tx/${tx.hash}">Blockscout Tx ↗</a>`,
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
    const vault = new ethers.Contract(C.AgentFlowRevenueVault, ABIS.VAULT, walletSigner);
    showBanner("Awaiting wallet signature — distributing RevenueVault (70/20/10)...", "");
    const tx = await vault.distribute(C.AgentFlowSuperchainERC20, { gasLimit: 250_000 });
    await tx.wait(1);
    showBanner(
      `Revenue distributed (70/20/10)! <a target="_blank" href="${INK_SEPOLIA.explorer}/tx/${tx.hash}">Blockscout Tx ↗</a>`,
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
      <td><a target="_blank" rel="noreferrer" href="${INK_SEPOLIA.explorer}/address/${addr}#code">✓ Verified Source ↗</a></td>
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
    await ensureInkSepoliaNetwork();
    showBanner("MetaMask switched to Ink Sepolia (763373).", "ok");
  } catch (e) {
    showBanner(`Network switch error: ${e.message}`, "err");
  }
});
$("btnRefresh").addEventListener("click", refreshAll);
$("quoteAction").addEventListener("change", updateQuote);
$("quoteAmount").addEventListener("input", updateQuote);
$("btnCreateAccount").addEventListener("click", createLiveAccount);
$("btnRebalance").addEventListener("click", runLiveRebalance);
$("btnSweepExecutor").addEventListener("click", sweepExecutorFees);
$("btnDistributeVault").addEventListener("click", distributeRevenue);
$("btnCopyMcp").addEventListener("click", async () => {
  await navigator.clipboard.writeText($("mcpConfigBlock").textContent);
  showBanner("MCP Server JSON copied to clipboard!", "ok");
});

renderContractsTable();
refreshAll();
