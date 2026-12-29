import { expect } from "chai";
import { ethers } from "hardhat";
import { Contract } from "ethers";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import {
  ERC7579_MODES,
  ERC7579_MODULE_TYPES,
  encodeDeFiExecutorInitData,
  encodeERC20PaymasterData,
  encodeSingleExecution,
  encodeSpendingLimitInitData,
  packUint128Pair,
} from "../sdk";

describe("Revenue Engine & DeFi Executor (AgentFlowRevenueVault + AgentDeFiExecutor + Full Multi-Source Split)", function () {
  const SWAP_FEE_BPS = 25;   // 0.25%
  const VAULT_FEE_BPS = 15;  // 0.15%
  const BRIDGE_FEE_BPS = 20; // 0.20%
  const ONE_DAY = 86_400;

  async function deployRevenueEngineFixture() {
    const [
      protocolOwner,
      accountOwner,
      operator,
      sponsorSigner,
      treasuryWallet,
      gasReserveWallet,
      opsWallet,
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
      { recipient: treasuryWallet.address, shareBps: 7000 },
      { recipient: gasReserveWallet.address, shareBps: 2000 },
      { recipient: opsWallet.address, shareBps: 1000 },
    ]);
    const revenueVaultAddr = await revenueVault.getAddress();

    const ecdsaValidator = await (await ethers.getContractFactory("ECDSAValidator")).deploy();
    const spendingHook = await (await ethers.getContractFactory("SpendingLimitHook")).deploy();
    const defiExecutor = await (await ethers.getContractFactory("AgentDeFiExecutor")).deploy(
      revenueVaultAddr,
      SWAP_FEE_BPS,
      VAULT_FEE_BPS
    );
    const liquidityExecutor = await (await ethers.getContractFactory("LiquidityGasExecutor")).deploy(
      revenueVaultAddr,
      BRIDGE_FEE_BPS
    );
    const paymaster = await (await ethers.getContractFactory("InkPaymasterAdapter")).deploy(
      await entryPoint.getAddress(),
      sponsorSigner.address,
      revenueVaultAddr,
      BRIDGE_FEE_BPS
    );
    await paymaster.deposit({ value: ethers.parseEther("5") });

    await revenueVault.setAuthorizedSource(await defiExecutor.getAddress(), true);
    await revenueVault.setAuthorizedSource(await liquidityExecutor.getAddress(), true);
    await revenueVault.setAuthorizedSource(await paymaster.getAddress(), true);

    const mockBridge = await (await ethers.getContractFactory("MockSuperchainTokenBridge")).deploy();
    const usdc = await (await ethers.getContractFactory("AgentFlowSuperchainERC20")).deploy(
      "Ink USDC",
      "USDC",
      6,
      await mockBridge.getAddress()
    );
    const weth = await (await ethers.getContractFactory("AgentFlowSuperchainERC20")).deploy(
      "Ink WETH",
      "WETH",
      18,
      await mockBridge.getAddress()
    );

    // Configure DEX Router: 1 USDC (1e6) -> 0.0005 WETH (5e14), i.e. rate = 5e26 (1e6 * 5e26 / 1e18 = 5e14)
    const dexRouter = await (await ethers.getContractFactory("MockDEXRouter")).deploy();
    await dexRouter.setRate(await usdc.getAddress(), await weth.getAddress(), ethers.parseUnits("5", 26));
    await weth.mint(await dexRouter.getAddress(), ethers.parseEther("100"));

    // Configure Yield Vault for USDC
    const yieldVault = await (await ethers.getContractFactory("MockYieldVault")).deploy(
      await usdc.getAddress()
    );

    // Configure Paymaster USDC gas token
    await paymaster.configureGasToken(await usdc.getAddress(), true, ethers.parseUnits("3000", 6), 500);

    const salt = ethers.id("defi-revenue-agent-1");
    const ecdsaInit = ethers.solidityPacked(["address"], [accountOwner.address]);
    const predicted = await factory["getAddress(bytes32,address,bytes)"](
      salt,
      await ecdsaValidator.getAddress(),
      ecdsaInit
    );

    const executorInit = ethers.AbiCoder.defaultAbiCoder().encode(
      ["tuple(address operator, address superchainBridge, address paymaster, uint256 maxSingleBridgeAmount)"],
      [
        {
          operator: operator.address,
          superchainBridge: await mockBridge.getAddress(),
          paymaster: await paymaster.getAddress(),
          maxSingleBridgeAmount: ethers.parseUnits("5000", 6),
        },
      ]
    );

    const hookInit = encodeSpendingLimitInitData({
      whitelistEnabled: true,
      whitelistedTargets: [
        await usdc.getAddress(),
        await dexRouter.getAddress(),
        await yieldVault.getAddress(),
        await mockBridge.getAddress(),
      ],
      whitelistedRecipients: [
        revenueVaultAddr,
        await dexRouter.getAddress(),
        await yieldVault.getAddress(),
        await liquidityExecutor.getAddress(),
        await paymaster.getAddress(),
        recipient.address,
      ],
      tokenLimits: [
        {
          token: await usdc.getAddress(),
          limit: ethers.parseUnits("5000", 6), // 5,000 USDC daily cap
          periodDuration: ONE_DAY,
        },
      ],
    });

    await factory.createAccount(salt, await ecdsaValidator.getAddress(), ecdsaInit, [
      {
        moduleTypeId: ERC7579_MODULE_TYPES.EXECUTOR,
        module: await defiExecutor.getAddress(),
        initData: encodeDeFiExecutorInitData({ operator: operator.address, paused: false }),
      },
      {
        moduleTypeId: ERC7579_MODULE_TYPES.EXECUTOR,
        module: await liquidityExecutor.getAddress(),
        initData: executorInit,
      },
      {
        moduleTypeId: ERC7579_MODULE_TYPES.HOOK,
        module: await spendingHook.getAddress(),
        initData: hookInit,
      },
    ]);

    const account = await ethers.getContractAt("AgentFlowAccount", predicted);
    await usdc.mint(predicted, ethers.parseUnits("10000", 6));

    return {
      protocolOwner,
      accountOwner,
      operator,
      treasuryWallet,
      gasReserveWallet,
      opsWallet,
      recipient,
      attacker,
      entryPoint,
      account,
      revenueVault,
      spendingHook,
      defiExecutor,
      liquidityExecutor,
      paymaster,
      dexRouter,
      yieldVault,
      mockBridge,
      usdc,
      weth,
    };
  }

  it("executes slippage-protected DeFi swap, streams 0.25% fee to RevenueVault, resets allowance, and accounts exact spend in SpendingLimitHook", async function () {
    const { operator, account, revenueVault, spendingHook, defiExecutor, dexRouter, usdc, weth } =
      await deployRevenueEngineFixture();

    const accountAddr = await account.getAddress();
    const usdcAddr = await usdc.getAddress();
    const wethAddr = await weth.getAddress();
    const routerAddr = await dexRouter.getAddress();
    const deadline = (await time.latest()) + 600;

    // Swap 2,000 USDC -> fee = 5 USDC (0.25%), net = 1,995 USDC -> 0.9975 WETH
    const amountIn = ethers.parseUnits("2000", 6);
    const expectedOut = ethers.parseEther("0.9975");

    await expect(
      (defiExecutor.connect(operator) as Contract).executeSwap(
        accountAddr,
        routerAddr,
        [usdcAddr, wethAddr],
        amountIn,
        expectedOut,
        deadline
      )
    )
      .to.emit(defiExecutor, "AgentSwapExecuted")
      .withArgs(
        accountAddr,
        routerAddr,
        usdcAddr,
        wethAddr,
        ethers.parseUnits("1995", 6),
        ethers.parseUnits("5", 6),
        expectedOut
      );

    expect(await weth.balanceOf(accountAddr)).to.equal(expectedOut);
    expect(await usdc.allowance(accountAddr, routerAddr)).to.equal(0n); // residual allowance cleared!
    expect(await usdc.balanceOf(await revenueVault.getAddress())).to.equal(ethers.parseUnits("5", 6));
    expect(await revenueVault.revenueBySource(await defiExecutor.getAddress(), usdcAddr)).to.equal(
      ethers.parseUnits("5", 6)
    );

    // Exact SpendingLimitHook accounting (5,000 - 2,000 = 3,000 remaining; zero double-counting!)
    expect(await spendingHook.getRemainingAllowance(accountAddr, usdcAddr)).to.equal(
      ethers.parseUnits("3000", 6)
    );

    // Slippage protection reverts when minAmountOut is unattainable
    await expect(
      (defiExecutor.connect(operator) as Contract).executeSwap(
        accountAddr,
        routerAddr,
        [usdcAddr, wethAddr],
        ethers.parseUnits("100", 6),
        ethers.parseEther("10"), // impossible output
        deadline
      )
    ).to.be.revertedWithCustomError(dexRouter, "InsufficientOutputAmount");
  });

  it("deposits into Yield Vault with 0.15% fee, earns yield, and withdraws principal + profit back to agent account", async function () {
    const { operator, account, revenueVault, spendingHook, defiExecutor, yieldVault, usdc } =
      await deployRevenueEngineFixture();

    const accountAddr = await account.getAddress();
    const usdcAddr = await usdc.getAddress();
    const vaultAddr = await yieldVault.getAddress();

    // Deposit 2,000 USDC -> 3 USDC fee (0.15%) to RevenueVault, 1,997 USDC into YieldVault
    await expect(
      (defiExecutor.connect(operator) as Contract).depositToYieldVault(
        accountAddr,
        vaultAddr,
        usdcAddr,
        ethers.parseUnits("2000", 6)
      )
    ).to.emit(defiExecutor, "AgentYieldDeposited");

    expect(await yieldVault.balanceOf(accountAddr)).to.equal(ethers.parseUnits("1997", 6));
    expect(await usdc.balanceOf(await revenueVault.getAddress())).to.equal(ethers.parseUnits("3", 6));
    expect(await spendingHook.getRemainingAllowance(accountAddr, usdcAddr)).to.equal(
      ethers.parseUnits("3000", 6)
    );

    // Simulate 10% yield accrued inside YieldVault (+199.7 USDC minted to vault)
    await usdc.mint(vaultAddr, ethers.parseUnits("199.7", 6));

    // Withdraw 2,100 USDC (principal + yield) back to agent account
    const balBefore = await usdc.balanceOf(accountAddr);
    await (defiExecutor.connect(operator) as Contract).withdrawFromYieldVault(
      accountAddr,
      vaultAddr,
      ethers.parseUnits("2100", 6)
    );
    expect(await usdc.balanceOf(accountAddr)).to.equal(balBefore + ethers.parseUnits("2100", 6));
  });

  it("aggregates multi-source revenue (DeFi Swap + Yield Vault + Bridge + Paymaster) and distributes 70/20/10 cleanly", async function () {
    const {
      protocolOwner,
      accountOwner,
      operator,
      treasuryWallet,
      gasReserveWallet,
      opsWallet,
      recipient,
      attacker,
      entryPoint,
      account,
      revenueVault,
      defiExecutor,
      liquidityExecutor,
      paymaster,
      dexRouter,
      yieldVault,
      usdc,
      weth,
    } = await deployRevenueEngineFixture();

    const accountAddr = await account.getAddress();
    const usdcAddr = await usdc.getAddress();
    const deadline = (await time.latest()) + 600;

    // 1. DeFi Swap: 1,000 USDC -> 2.50 USDC fee straight into RevenueVault
    await (defiExecutor.connect(operator) as Contract).executeSwap(
      accountAddr,
      await dexRouter.getAddress(),
      [usdcAddr, await weth.getAddress()],
      ethers.parseUnits("1000", 6),
      1n,
      deadline
    );

    // 2. Yield Vault Deposit: 1,000 USDC -> 1.50 USDC fee straight into RevenueVault
    await (defiExecutor.connect(operator) as Contract).depositToYieldVault(
      accountAddr,
      await yieldVault.getAddress(),
      usdcAddr,
      ethers.parseUnits("1000", 6)
    );

    // 3. Superchain Bridge: 1,000 USDC -> 2.00 USDC fee accumulated in LiquidityGasExecutor -> swept to RevenueVault
    await (liquidityExecutor.connect(operator) as Contract).bridgeSuperchainLiquidity(
      accountAddr,
      usdcAddr,
      recipient.address,
      ethers.parseUnits("1000", 6),
      57073
    );
    await (liquidityExecutor.connect(protocolOwner) as Contract).withdrawFees(usdcAddr);

    // 4. Paymaster ERC-20 Gas op -> gas reimbursement + 0.20% fee swept to RevenueVault
    await (liquidityExecutor.connect(operator) as Contract).approvePaymasterGasToken(
      accountAddr,
      usdcAddr,
      ethers.parseUnits("50", 6)
    );
    const transferOp = {
      sender: accountAddr,
      nonce: await entryPoint.getNonce(accountAddr, 0),
      initCode: "0x",
      callData: account.interface.encodeFunctionData("execute", [
        ERC7579_MODES.SINGLE_DEFAULT,
        encodeSingleExecution(
          usdcAddr,
          0n,
          usdc.interface.encodeFunctionData("transfer", [recipient.address, ethers.parseUnits("100", 6)])
        ),
      ]),
      accountGasLimits: packUint128Pair(400_000n, 400_000n),
      preVerificationGas: 50_000n,
      gasFees: packUint128Pair(1_000_000_000n, 2_000_000_000n),
      paymasterAndData: encodeERC20PaymasterData(
        await paymaster.getAddress(),
        150_000n,
        150_000n,
        usdcAddr
      ),
      signature: "0x",
    };
    transferOp.signature = await accountOwner.signMessage(
      ethers.getBytes(await entryPoint.getUserOpHash(transferOp))
    );
    await entryPoint.handleOps([transferOp], protocolOwner.address);
    await (paymaster.connect(protocolOwner) as Contract).withdrawFees(usdcAddr);

    // Unauthorized caller CANNOT distribute or withdraw from RevenueVault
    await expect(
      (revenueVault.connect(attacker) as Contract).distribute(usdcAddr)
    ).to.be.revertedWithCustomError(revenueVault, "UnauthorizedOwner");

    // Owner distributes 100% of vault USDC across 70% / 20% / 10% splits
    const totalPending = await revenueVault.pendingBalance(usdcAddr);
    expect(totalPending).to.be.gte(ethers.parseUnits("6", 6)); // 2.5 + 1.5 + 2.0 + paymaster gas/fee

    await expect((revenueVault.connect(protocolOwner) as Contract).distribute(usdcAddr)).to.emit(
      revenueVault,
      "RevenueDistributed"
    );

    const tBal = await usdc.balanceOf(treasuryWallet.address);
    const gBal = await usdc.balanceOf(gasReserveWallet.address);
    const oBal = await usdc.balanceOf(opsWallet.address);

    // Zero trapped dust: sum of all 3 payouts equals exact totalPending
    expect(tBal + gBal + oBal).to.equal(totalPending);
    expect(tBal).to.equal((totalPending * 7000n) / 10_000n);
    expect(gBal).to.equal((totalPending * 2000n) / 10_000n);
    expect(await revenueVault.pendingBalance(usdcAddr)).to.equal(0n);
  });

  it("enforces circuit breaker pause, fee caps, and split validation", async function () {
    const {
      protocolOwner,
      accountOwner,
      operator,
      attacker,
      entryPoint,
      account,
      revenueVault,
      defiExecutor,
      dexRouter,
      usdc,
      weth,
    } = await deployRevenueEngineFixture();

    const accountAddr = await account.getAddress();
    const deadline = (await time.latest()) + 600;

    // Fee cap > 500 bps blocked
    await expect(
      (defiExecutor.connect(protocolOwner) as Contract).setSwapFeeBps(501)
    ).to.be.revertedWithCustomError(defiExecutor, "FeeTooHigh");
    await expect(
      (defiExecutor.connect(protocolOwner) as Contract).setVaultFeeBps(501)
    ).to.be.revertedWithCustomError(defiExecutor, "FeeTooHigh");

    // Invalid split sum (!= 10_000) blocked
    await expect(
      (revenueVault.connect(protocolOwner) as Contract).setSplits([
        { recipient: protocolOwner.address, shareBps: 5000 },
      ])
    ).to.be.revertedWithCustomError(revenueVault, "InvalidSplitConfig");

    // Non-operator blocked on executeSwap
    await expect(
      (defiExecutor.connect(attacker) as Contract).executeSwap(
        accountAddr,
        await dexRouter.getAddress(),
        [await usdc.getAddress(), await weth.getAddress()],
        ethers.parseUnits("100", 6),
        1n,
        deadline
      )
    ).to.be.revertedWithCustomError(defiExecutor, "UnauthorizedOperator");

    // Account owner activates circuit breaker pause via UserOp (note: defiExecutor needs to be whitelisted target or call via owner)
    await entryPoint.depositTo(accountAddr, { value: ethers.parseEther("1") });
    const allowDeFiTarget = (
      await ethers.getContractAt("SpendingLimitHook", await account.getGlobalHook())
    ).interface.encodeFunctionData("setTargetWhitelist", [await defiExecutor.getAddress(), true]);

    const whitelistOp = {
      sender: accountAddr,
      nonce: await entryPoint.getNonce(accountAddr, 0),
      initCode: "0x",
      callData: account.interface.encodeFunctionData("execute", [
        ERC7579_MODES.SINGLE_DEFAULT,
        encodeSingleExecution(await account.getGlobalHook(), 0n, allowDeFiTarget),
      ]),
      accountGasLimits: packUint128Pair(400_000n, 400_000n),
      preVerificationGas: 50_000n,
      gasFees: packUint128Pair(1_000_000_000n, 2_000_000_000n),
      paymasterAndData: "0x",
      signature: "0x",
    };
    whitelistOp.signature = await accountOwner.signMessage(
      ethers.getBytes(await entryPoint.getUserOpHash(whitelistOp))
    );
    await entryPoint.handleOps([whitelistOp], protocolOwner.address);

    const pauseOp = {
      sender: accountAddr,
      nonce: await entryPoint.getNonce(accountAddr, 0),
      initCode: "0x",
      callData: account.interface.encodeFunctionData("execute", [
        ERC7579_MODES.SINGLE_DEFAULT,
        encodeSingleExecution(
          await defiExecutor.getAddress(),
          0n,
          defiExecutor.interface.encodeFunctionData("setAccountConfig", [operator.address, true])
        ),
      ]),
      accountGasLimits: packUint128Pair(400_000n, 400_000n),
      preVerificationGas: 50_000n,
      gasFees: packUint128Pair(1_000_000_000n, 2_000_000_000n),
      paymasterAndData: "0x",
      signature: "0x",
    };
    pauseOp.signature = await accountOwner.signMessage(
      ethers.getBytes(await entryPoint.getUserOpHash(pauseOp))
    );
    await entryPoint.handleOps([pauseOp], protocolOwner.address);

    await expect(
      (defiExecutor.connect(operator) as Contract).executeSwap(
        accountAddr,
        await dexRouter.getAddress(),
        [await usdc.getAddress(), await weth.getAddress()],
        ethers.parseUnits("100", 6),
        1n,
        deadline
      )
    ).to.be.revertedWithCustomError(defiExecutor, "AccountPaused");
  });
});
