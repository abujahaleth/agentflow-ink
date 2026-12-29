import { expect } from "chai";
import { ethers } from "hardhat";
import { Contract } from "ethers";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import {
  AGENTFLOW_TOOL_SCHEMAS,
  ERC7579_MODES,
  ERC7579_MODULE_TYPES,
  FEE_ACTION_TYPES,
  encodeDeFiExecutorInitData,
  encodeSingleExecution,
  encodeSponsoredPaymasterData,
  packUint128Pair,
  resolveFeeTier,
  signPaymasterSponsorship,
} from "../sdk";

describe("Volume-Tiered Low-Margin Fee Engine (AgentFlowFeeTierManager + Anti-Spam Paymaster)", function () {
  async function deployTierFixture() {
    const [
      protocolOwner,
      accountOwner,
      operator,
      sponsorSigner,
      treasuryWallet,
      recipient,
      attacker,
    ] = await ethers.getSigners();

    const entryPoint = await (await ethers.getContractFactory("MockEntryPoint")).deploy();
    const accountImpl = await (await ethers.getContractFactory("AgentFlowAccount")).deploy(
      await entryPoint.getAddress()
    );
    const factory = await (await ethers.getContractFactory("AgentFlowAccountFactory")).deploy(
      await accountImpl.getAddress()
    );

    const revenueVault = await (await ethers.getContractFactory("AgentFlowRevenueVault")).deploy([
      { recipient: treasuryWallet.address, shareBps: 10000 },
    ]);
    const feeTierManager = await (await ethers.getContractFactory("AgentFlowFeeTierManager")).deploy();

    const ecdsaValidator = await (await ethers.getContractFactory("ECDSAValidator")).deploy();
    const defiExecutor = await (await ethers.getContractFactory("AgentDeFiExecutor")).deploy(
      await revenueVault.getAddress(),
      8,
      5
    );
    const liquidityExecutor = await (await ethers.getContractFactory("LiquidityGasExecutor")).deploy(
      await revenueVault.getAddress(),
      5
    );
    const paymaster = await (await ethers.getContractFactory("InkPaymasterAdapter")).deploy(
      await entryPoint.getAddress(),
      sponsorSigner.address,
      await revenueVault.getAddress(),
      5
    );
    await paymaster.deposit({ value: ethers.parseEther("5") });

    await defiExecutor.setFeeTierManager(await feeTierManager.getAddress());
    await liquidityExecutor.setFeeTierManager(await feeTierManager.getAddress());
    await feeTierManager.setAuthorizedRecorder(await defiExecutor.getAddress(), true);
    await feeTierManager.setAuthorizedRecorder(await liquidityExecutor.getAddress(), true);
    await revenueVault.setAuthorizedSource(await defiExecutor.getAddress(), true);

    const bridge = await (await ethers.getContractFactory("MockSuperchainTokenBridge")).deploy();
    const usdc = await (await ethers.getContractFactory("AgentFlowSuperchainERC20")).deploy(
      "Ink USDC",
      "USDC",
      6,
      await bridge.getAddress()
    );
    const weth = await (await ethers.getContractFactory("AgentFlowSuperchainERC20")).deploy(
      "Ink WETH",
      "WETH",
      18,
      await bridge.getAddress()
    );

    const dexRouter = await (await ethers.getContractFactory("MockDEXRouter")).deploy();
    await dexRouter.setRate(await usdc.getAddress(), await weth.getAddress(), ethers.parseUnits("5", 26));
    await weth.mint(await dexRouter.getAddress(), ethers.parseEther("1000"));

    const salt = ethers.id("tier-bot-account-1");
    const ecdsaInit = ethers.solidityPacked(["address"], [accountOwner.address]);
    const predicted = await factory["getAddress(bytes32,address,bytes)"](
      salt,
      await ecdsaValidator.getAddress(),
      ecdsaInit
    );

    await factory.createAccount(salt, await ecdsaValidator.getAddress(), ecdsaInit, [
      {
        moduleTypeId: ERC7579_MODULE_TYPES.EXECUTOR,
        module: await defiExecutor.getAddress(),
        initData: encodeDeFiExecutorInitData({ operator: operator.address, paused: false }),
      },
      {
        moduleTypeId: ERC7579_MODULE_TYPES.EXECUTOR,
        module: await liquidityExecutor.getAddress(),
        initData: ethers.AbiCoder.defaultAbiCoder().encode(
          ["tuple(address operator, address superchainBridge, address paymaster, uint256 maxSingleBridgeAmount)"],
          [
            {
              operator: operator.address,
              superchainBridge: await bridge.getAddress(),
              paymaster: await paymaster.getAddress(),
              maxSingleBridgeAmount: 0n,
            },
          ]
        ),
      },
    ]);

    const account = await ethers.getContractAt("AgentFlowAccount", predicted);
    await usdc.mint(predicted, ethers.parseUnits("1000000", 6)); // 1,000,000 USDC whale test balance

    return {
      protocolOwner,
      accountOwner,
      operator,
      sponsorSigner,
      recipient,
      attacker,
      entryPoint,
      account,
      revenueVault,
      feeTierManager,
      defiExecutor,
      liquidityExecutor,
      paymaster,
      dexRouter,
      usdc,
      weth,
    };
  }

  it("automatically discounts fees as bot crosses Tier 0 ($0+) -> Tier 1 ($50k+) -> Tier 2 ($500k+) across modules", async function () {
    const {
      operator,
      recipient,
      account,
      revenueVault,
      feeTierManager,
      defiExecutor,
      liquidityExecutor,
      dexRouter,
      usdc,
      weth,
    } = await deployTierFixture();

    const accountAddr = await account.getAddress();
    const usdcAddr = await usdc.getAddress();
    const wethAddr = await weth.getAddress();
    const routerAddr = await dexRouter.getAddress();
    const deadline = (await time.latest()) + 600;

    // Tier 0 check: 8 bps swap, 5 bps vault, 5 bps liquidity
    expect(await defiExecutor.getEffectiveSwapFeeBps(accountAddr)).to.equal(8n);
    expect(await defiExecutor.getEffectiveVaultFeeBps(accountAddr)).to.equal(5n);
    expect(await liquidityExecutor.getEffectiveFeeBps(accountAddr)).to.equal(5n);

    // Trade 1: 30,000 USDC swap @ 8 bps = 24.00 USDC fee
    await (defiExecutor.connect(operator) as Contract).executeSwap(
      accountAddr,
      routerAddr,
      [usdcAddr, wethAddr],
      ethers.parseUnits("30000", 6),
      1n,
      deadline
    );
    expect(await revenueVault.pendingBalance(usdcAddr)).to.equal(ethers.parseUnits("24", 6));

    // Trade 2 (different module!): 25,000 USDC rebalance @ 5 bps = 12.50 USDC fee
    // Combined volume = 55,000 USDC -> automatically unlocks Tier 1 (Pro Bot)!
    await (liquidityExecutor.connect(operator) as Contract).rebalanceLiquidity(
      accountAddr,
      usdcAddr,
      recipient.address,
      ethers.parseUnits("25000", 6)
    );
    expect(await liquidityExecutor.accumulatedFees(usdcAddr)).to.equal(ethers.parseUnits("12.5", 6));
    expect(await feeTierManager.accountVolume(accountAddr)).to.equal(ethers.parseUnits("55000", 6));

    // Verify Tier 1 (Pro Bot) active: 5 bps swap, 3 bps vault, 3 bps liquidity
    expect(await defiExecutor.getEffectiveSwapFeeBps(accountAddr)).to.equal(5n);
    expect(await liquidityExecutor.getEffectiveFeeBps(accountAddr)).to.equal(3n);

    // Trade 3: 450,000 USDC swap @ Tier 1 (5 bps) = 225.00 USDC fee
    // Combined volume = 505,000 USDC -> automatically unlocks Tier 2 (Whale Bot)!
    await (defiExecutor.connect(operator) as Contract).executeSwap(
      accountAddr,
      routerAddr,
      [usdcAddr, wethAddr],
      ethers.parseUnits("450000", 6),
      1n,
      deadline
    );
    expect(await revenueVault.pendingBalance(usdcAddr)).to.equal(ethers.parseUnits("249", 6)); // 24 + 225

    // Verify Tier 2 (Whale Bot) active: 2 bps swap, 1 bp vault, 1 bp liquidity
    expect(await defiExecutor.getEffectiveSwapFeeBps(accountAddr)).to.equal(2n);
    expect(await defiExecutor.getEffectiveVaultFeeBps(accountAddr)).to.equal(1n);
    expect(await liquidityExecutor.getEffectiveFeeBps(accountAddr)).to.equal(1n);

    // Trade 4: 100,000 USDC swap @ Tier 2 (2 bps) = only 20.00 USDC fee!
    await (defiExecutor.connect(operator) as Contract).executeSwap(
      accountAddr,
      routerAddr,
      [usdcAddr, wethAddr],
      ethers.parseUnits("100000", 6),
      1n,
      deadline
    );
    expect(await revenueVault.pendingBalance(usdcAddr)).to.equal(ethers.parseUnits("269", 6)); // 249 + 20
  });

  it("supports VIP custom partner overrides and blocks unauthorized tier/volume manipulation", async function () {
    const { protocolOwner, attacker, account, feeTierManager, defiExecutor, usdc } =
      await deployTierFixture();
    const accountAddr = await account.getAddress();

    // Unauthorized callers cannot record fake volume or change overrides/tiers
    await expect(
      (feeTierManager.connect(attacker) as Contract).recordVolume(
        accountAddr,
        await usdc.getAddress(),
        ethers.parseUnits("999999", 6)
      )
    ).to.be.revertedWithCustomError(feeTierManager, "UnauthorizedRecorder");

    await expect(
      (feeTierManager.connect(attacker) as Contract).setCustomOverride(accountAddr, true, 0, 0, 0)
    ).to.be.revertedWithCustomError(feeTierManager, "UnauthorizedOwner");

    // Owner grants 0 bps VIP promo to flagship partner bot
    await (feeTierManager.connect(protocolOwner) as Contract).setCustomOverride(
      accountAddr,
      true,
      1,
      0,
      0
    );
    expect(await defiExecutor.getEffectiveSwapFeeBps(accountAddr)).to.equal(1n);
    expect(await defiExecutor.getEffectiveVaultFeeBps(accountAddr)).to.equal(0n);

    // Verify SDK tier helper & AI Agent tool schemas stay aligned with on-chain constants
    expect(resolveFeeTier(0n).tier.swapFeeBps).to.equal(8);
    expect(resolveFeeTier(50_000n * 1_000_000n).tier.swapFeeBps).to.equal(5);
    expect(resolveFeeTier(500_000n * 1_000_000n).tier.swapFeeBps).to.equal(2);
    expect(FEE_ACTION_TYPES.SWAP).to.equal(0);
    expect(AGENTFLOW_TOOL_SCHEMAS.length).to.equal(5);
  });

  it("enforces Paymaster maxSponsoredGasWei anti-drain protection on sponsored UserOps", async function () {
    const { protocolOwner, accountOwner, sponsorSigner, recipient, entryPoint, account, paymaster, usdc } =
      await deployTierFixture();

    // Set strict 0.0001 ETH max gas cap per sponsored op
    await (paymaster.connect(protocolOwner) as Contract).setMaxSponsoredGasWei(
      ethers.parseEther("0.0001")
    );

    const now = await time.latest();
    const expensiveOp = {
      sender: await account.getAddress(),
      nonce: await entryPoint.getNonce(await account.getAddress(), 0),
      initCode: "0x",
      callData: account.interface.encodeFunctionData("execute", [
        ERC7579_MODES.SINGLE_DEFAULT,
        encodeSingleExecution(
          await usdc.getAddress(),
          0n,
          usdc.interface.encodeFunctionData("transfer", [recipient.address, ethers.parseUnits("10", 6)])
        ),
      ]),
      accountGasLimits: packUint128Pair(500_000n, 500_000n),
      preVerificationGas: 100_000n,
      gasFees: packUint128Pair(1_000_000_000n, 1_000_000_000n), // 1.1M * 1 gwei = 0.0011 ETH > 0.0001 ETH cap!
      paymasterAndData: "0x",
      signature: "0x",
    };

    const sponsorHash = await paymaster.getSponsorHash(expensiveOp, now + 600, now);
    expensiveOp.paymasterAndData = encodeSponsoredPaymasterData(
      await paymaster.getAddress(),
      150_000n,
      100_000n,
      now + 600,
      now,
      await signPaymasterSponsorship(sponsorSigner, sponsorHash)
    );
    expensiveOp.signature = await accountOwner.signMessage(
      ethers.getBytes(await entryPoint.getUserOpHash(expensiveOp))
    );

    await expect(
      entryPoint.handleOps([expensiveOp], protocolOwner.address)
    ).to.be.revertedWithCustomError(paymaster, "SponsoredGasCapExceeded");
  });
});
