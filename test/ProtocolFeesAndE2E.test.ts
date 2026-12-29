import { expect } from "chai";
import { ethers } from "hardhat";
import { Contract } from "ethers";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import {
  ERC7579_MODES,
  ERC7579_MODULE_TYPES,
  buildTokenAgentSessionConfig,
  buildValidatorNonceKey,
  computePermissionId,
  encodeERC20PaymasterData,
  encodeSingleExecution,
  encodeSmartSessionsInitData,
  encodeSpendingLimitInitData,
  encodeSponsoredPaymasterData,
  packUint128Pair,
  signPaymasterSponsorship,
  signSmartSessionUserOp,
} from "../sdk";

describe("Protocol Fee Layer & Full-Stack E2E (Executor + Paymaster + Account + SmartSessions + Hook)", function () {
  const FEE_BPS = 20; // 0.20%
  const ONE_DAY = 86_400;

  async function deployFullStackFixture() {
    const [
      protocolOwner,
      accountOwner,
      operator,
      sessionSigner,
      sponsorSigner,
      treasury,
      newTreasury,
      recipient,
      attacker,
    ] = await ethers.getSigners();
    const chainId = Number((await ethers.provider.getNetwork()).chainId);

    const entryPoint = await (await ethers.getContractFactory("MockEntryPoint")).deploy();
    const accountImpl = await (await ethers.getContractFactory("AgentFlowAccount")).deploy(
      await entryPoint.getAddress()
    );
    const factory = await (await ethers.getContractFactory("AgentFlowAccountFactory")).deploy(
      await accountImpl.getAddress()
    );

    const ecdsaValidator = await (await ethers.getContractFactory("ECDSAValidator")).deploy();
    const smartSessions = await (await ethers.getContractFactory("SmartSessionsValidator")).deploy();
    const liquidityExecutor = await (await ethers.getContractFactory("LiquidityGasExecutor")).deploy(
      treasury.address,
      FEE_BPS
    );
    const callbackFallback = await (await ethers.getContractFactory("AgentCallbackFallback")).deploy();
    const spendingHook = await (await ethers.getContractFactory("SpendingLimitHook")).deploy();
    const mockBridge = await (await ethers.getContractFactory("MockSuperchainTokenBridge")).deploy();

    const paymaster = await (await ethers.getContractFactory("InkPaymasterAdapter")).deploy(
      await entryPoint.getAddress(),
      sponsorSigner.address,
      treasury.address,
      FEE_BPS
    );
    await paymaster.deposit({ value: ethers.parseEther("10") });

    const usdc = await (await ethers.getContractFactory("AgentFlowSuperchainERC20")).deploy(
      "Ink USDC",
      "USDC",
      6,
      await mockBridge.getAddress()
    );

    // 3,000 USDC per ETH, 5% gas oracle markup
    await paymaster.configureGasToken(
      await usdc.getAddress(),
      true,
      ethers.parseUnits("3000", 6),
      500
    );

    const now = await time.latest();
    const sessionSalt = ethers.id("full-stack-session");
    const sessionConfig = buildTokenAgentSessionConfig({
      sessionKey: sessionSigner.address,
      salt: sessionSalt,
      targetToken: await usdc.getAddress(),
      maxTotalUses: 5,
      maxTransferUses: 4,
      maxApproveUses: 1,
      validAfter: now,
      validUntil: now + 3600,
    });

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

    const profileSelector = callbackFallback.interface.getFunction("getAgentProfile")!.selector;
    const fallbackInit = ethers.AbiCoder.defaultAbiCoder().encode(
      ["bytes4", "bytes1", "bytes"],
      [profileSelector, "0xfe", "0x"]
    );

    const hookInit = encodeSpendingLimitInitData({
      whitelistEnabled: true,
      whitelistedTargets: [await usdc.getAddress(), await mockBridge.getAddress()],
      whitelistedRecipients: [
        recipient.address,
        await liquidityExecutor.getAddress(),
        await paymaster.getAddress(),
      ],
      tokenLimits: [
        {
          token: await usdc.getAddress(),
          limit: ethers.parseUnits("2000", 6), // 2,000 USDC daily cap
          periodDuration: ONE_DAY,
        },
      ],
    });

    const salt = ethers.id("agentflow-full-stack-1");
    const ecdsaInit = ethers.solidityPacked(["address"], [accountOwner.address]);
    const predicted = await factory["getAddress(bytes32,address,bytes)"](
      salt,
      await ecdsaValidator.getAddress(),
      ecdsaInit
    );

    await factory.createAccount(salt, await ecdsaValidator.getAddress(), ecdsaInit, [
      {
        moduleTypeId: ERC7579_MODULE_TYPES.VALIDATOR,
        module: await smartSessions.getAddress(),
        initData: encodeSmartSessionsInitData([sessionConfig]),
      },
      {
        moduleTypeId: ERC7579_MODULE_TYPES.EXECUTOR,
        module: await liquidityExecutor.getAddress(),
        initData: executorInit,
      },
      {
        moduleTypeId: ERC7579_MODULE_TYPES.FALLBACK,
        module: await callbackFallback.getAddress(),
        initData: fallbackInit,
      },
      {
        moduleTypeId: ERC7579_MODULE_TYPES.HOOK,
        module: await spendingHook.getAddress(),
        initData: hookInit,
      },
    ]);

    const account = await ethers.getContractAt("AgentFlowAccount", predicted);
    await usdc.mint(predicted, ethers.parseUnits("10000", 6));

    const permissionId = computePermissionId(
      chainId,
      await smartSessions.getAddress(),
      predicted,
      sessionSigner.address,
      sessionSalt
    );

    return {
      protocolOwner,
      accountOwner,
      operator,
      sessionSigner,
      sponsorSigner,
      treasury,
      newTreasury,
      recipient,
      attacker,
      entryPoint,
      account,
      smartSessions,
      liquidityExecutor,
      spendingHook,
      mockBridge,
      paymaster,
      usdc,
      permissionId,
    };
  }

  describe("LiquidityGasExecutor Protocol Fee Mechanics", function () {
    it("deducts exact 0.20% (20 bps) fee on rebalanceLiquidity & bridgeSuperchainLiquidity and withdraws to treasury", async function () {
      const {
        protocolOwner,
        operator,
        treasury,
        newTreasury,
        recipient,
        account,
        liquidityExecutor,
        spendingHook,
        usdc,
      } = await deployFullStackFixture();

      const accountAddr = await account.getAddress();
      const usdcAddr = await usdc.getAddress();

      // 1. Rebalance 1,000 USDC -> 2 USDC fee (0.20%), 998 USDC to recipient
      await expect(
        (liquidityExecutor.connect(operator) as Contract).rebalanceLiquidity(
          accountAddr,
          usdcAddr,
          recipient.address,
          ethers.parseUnits("1000", 6)
        )
      )
        .to.emit(liquidityExecutor, "ProtocolFeeCollected")
        .withArgs(accountAddr, usdcAddr, ethers.parseUnits("2", 6), treasury.address);

      expect(await usdc.balanceOf(recipient.address)).to.equal(ethers.parseUnits("998", 6));
      expect(await liquidityExecutor.accumulatedFees(usdcAddr)).to.equal(ethers.parseUnits("2", 6));

      // SpendingLimitHook tracked exact 1,000 USDC total (no double-counting)
      expect(await spendingHook.getRemainingAllowance(accountAddr, usdcAddr)).to.equal(
        ethers.parseUnits("1000", 6)
      );

      // 2. Bridge 500 USDC -> 1 USDC fee (0.20%), 499 USDC burned & bridged
      await expect(
        (liquidityExecutor.connect(operator) as Contract).bridgeSuperchainLiquidity(
          accountAddr,
          usdcAddr,
          recipient.address,
          ethers.parseUnits("500", 6),
          57073
        )
      )
        .to.emit(liquidityExecutor, "ProtocolFeeCollected")
        .withArgs(accountAddr, usdcAddr, ethers.parseUnits("1", 6), treasury.address);

      expect(await liquidityExecutor.accumulatedFees(usdcAddr)).to.equal(ethers.parseUnits("3", 6));

      // SpendingLimitHook postCheck accounted exact 500 USDC (1 fee + 499 bridge burn -> 500 left)
      expect(await spendingHook.getRemainingAllowance(accountAddr, usdcAddr)).to.equal(
        ethers.parseUnits("500", 6)
      );

      // 3. Attempting to rebalance 600 USDC exceeds remaining 500 USDC SpendingLimitHook cap
      await expect(
        (liquidityExecutor.connect(operator) as Contract).rebalanceLiquidity(
          accountAddr,
          usdcAddr,
          recipient.address,
          ethers.parseUnits("600", 6)
        )
      ).to.be.revertedWithCustomError(spendingHook, "SpendingLimitExceeded");

      // 4. Owner withdraws accumulated 3 USDC fees to treasury
      await expect((liquidityExecutor.connect(protocolOwner) as Contract).withdrawFees(usdcAddr))
        .to.emit(liquidityExecutor, "FeesWithdrawn")
        .withArgs(treasury.address, usdcAddr, ethers.parseUnits("3", 6));

      expect(await usdc.balanceOf(treasury.address)).to.equal(ethers.parseUnits("3", 6));
      expect(await liquidityExecutor.accumulatedFees(usdcAddr)).to.equal(0n);

      // Withdrawing again with 0 balance reverts
      await expect(
        (liquidityExecutor.connect(protocolOwner) as Contract).withdrawFees(usdcAddr)
      ).to.be.revertedWithCustomError(liquidityExecutor, "NoFeesToWithdraw");

      // 5. Owner updates treasury & feeBps (to 50 bps = 0.50%), next rebalance routes fee to newTreasury
      await (liquidityExecutor.connect(protocolOwner) as Contract).setTreasury(newTreasury.address);
      await (liquidityExecutor.connect(protocolOwner) as Contract).setFeeBps(50);

      await (liquidityExecutor.connect(operator) as Contract).rebalanceLiquidity(
        accountAddr,
        usdcAddr,
        recipient.address,
        ethers.parseUnits("400", 6)
      );
      await (liquidityExecutor.connect(protocolOwner) as Contract).withdrawFees(usdcAddr);
      expect(await usdc.balanceOf(newTreasury.address)).to.equal(ethers.parseUnits("2", 6));
    });

    it("enforces MAX_FEE_BPS cap and blocks unauthorized fee admin or withdrawal calls", async function () {
      const { protocolOwner, accountOwner, operator, attacker, liquidityExecutor, usdc } =
        await deployFullStackFixture();
      const usdcAddr = await usdc.getAddress();

      // Fee cap (> 500 bps) blocked
      await expect(
        (liquidityExecutor.connect(protocolOwner) as Contract).setFeeBps(501)
      ).to.be.revertedWithCustomError(liquidityExecutor, "FeeTooHigh");

      // Zero treasury blocked
      await expect(
        (liquidityExecutor.connect(protocolOwner) as Contract).setTreasury(ethers.ZeroAddress)
      ).to.be.revertedWithCustomError(liquidityExecutor, "InvalidTreasury");

      // Non-owners cannot change feeBps, treasury, or withdrawFees
      for (const unauthorized of [attacker, operator, accountOwner]) {
        await expect(
          (liquidityExecutor.connect(unauthorized) as Contract).setFeeBps(10)
        ).to.be.revertedWithCustomError(liquidityExecutor, "UnauthorizedOwner");

        await expect(
          (liquidityExecutor.connect(unauthorized) as Contract).setTreasury(attacker.address)
        ).to.be.revertedWithCustomError(liquidityExecutor, "UnauthorizedOwner");

        await expect(
          (liquidityExecutor.connect(unauthorized) as Contract).withdrawFees(usdcAddr)
        ).to.be.revertedWithCustomError(liquidityExecutor, "UnauthorizedOwner");
      }
    });
  });

  describe("InkPaymasterAdapter Protocol Fee Mechanics & Full-Stack E2E", function () {
    it("collects and withdraws ERC-20 and Sponsored ETH protocol fees and executes SmartSession + Hook + Paymaster E2E", async function () {
      const {
        protocolOwner,
        operator,
        sessionSigner,
        sponsorSigner,
        treasury,
        recipient,
        attacker,
        entryPoint,
        account,
        smartSessions,
        liquidityExecutor,
        spendingHook,
        paymaster,
        usdc,
        permissionId,
      } = await deployFullStackFixture();

      const accountAddr = await account.getAddress();
      const usdcAddr = await usdc.getAddress();
      const paymasterAddr = await paymaster.getAddress();

      // Approve paymaster for ERC-20 gas (within SpendingLimitHook)
      await (liquidityExecutor.connect(operator) as Contract).approvePaymasterGasToken(
        accountAddr,
        usdcAddr,
        ethers.parseUnits("100", 6)
      );

      // 1. SmartSession UserOp using ERC-20 Gas Paymaster (Account has 0 ETH!)
      const sessionNonceKey = buildValidatorNonceKey(await smartSessions.getAddress(), 0);
      const transferData = usdc.interface.encodeFunctionData("transfer", [
        recipient.address,
        ethers.parseUnits("250", 6),
      ]);

      const erc20Op = {
        sender: accountAddr,
        nonce: await entryPoint.getNonce(accountAddr, sessionNonceKey),
        initCode: "0x",
        callData: account.interface.encodeFunctionData("execute", [
          ERC7579_MODES.SINGLE_DEFAULT,
          encodeSingleExecution(usdcAddr, 0n, transferData),
        ]),
        accountGasLimits: packUint128Pair(450_000n, 450_000n),
        preVerificationGas: 50_000n,
        gasFees: packUint128Pair(1_000_000_000n, 2_000_000_000n),
        paymasterAndData: encodeERC20PaymasterData(paymasterAddr, 150_000n, 150_000n, usdcAddr),
        signature: "0x",
      };
      erc20Op.signature = await signSmartSessionUserOp(
        sessionSigner,
        permissionId,
        await entryPoint.getUserOpHash(erc20Op)
      );

      await expect(entryPoint.handleOps([erc20Op], protocolOwner.address)).to.emit(
        paymaster,
        "ProtocolFeeCollected"
      );

      expect(await usdc.balanceOf(recipient.address)).to.equal(ethers.parseUnits("250", 6));

      const accruedUsdcFee = await paymaster.accumulatedFees(usdcAddr);
      expect(accruedUsdcFee).to.be.gt(0n);

      // Unauthorized withdrawal blocked
      await expect(
        (paymaster.connect(attacker) as Contract).withdrawFees(usdcAddr)
      ).to.be.revertedWithCustomError(paymaster, "Unauthorized");

      // Owner withdraws accumulated USDC protocol fees to treasury
      const treasuryUsdcBefore = await usdc.balanceOf(treasury.address);
      await expect((paymaster.connect(protocolOwner) as Contract).withdrawFees(usdcAddr))
        .to.emit(paymaster, "FeesWithdrawn")
        .withArgs(treasury.address, usdcAddr, accruedUsdcFee);

      expect(await usdc.balanceOf(treasury.address)).to.equal(treasuryUsdcBefore + accruedUsdcFee);
      expect(await paymaster.accumulatedFees(usdcAddr)).to.equal(0n);

      // 2. Sponsored (Gasless) SmartSession UserOp accrues ETH protocol fee
      const now = await time.latest();
      const sponsoredOp = {
        sender: accountAddr,
        nonce: await entryPoint.getNonce(accountAddr, sessionNonceKey),
        initCode: "0x",
        callData: account.interface.encodeFunctionData("execute", [
          ERC7579_MODES.SINGLE_DEFAULT,
          encodeSingleExecution(
            usdcAddr,
            0n,
            usdc.interface.encodeFunctionData("transfer", [
              recipient.address,
              ethers.parseUnits("100", 6),
            ])
          ),
        ]),
        accountGasLimits: packUint128Pair(450_000n, 450_000n),
        preVerificationGas: 50_000n,
        gasFees: packUint128Pair(1_000_000_000n, 2_000_000_000n),
        paymasterAndData: "0x",
        signature: "0x",
      };
      const sponsorHash = await paymaster.getSponsorHash(sponsoredOp, now + 600, now);
      sponsoredOp.paymasterAndData = encodeSponsoredPaymasterData(
        paymasterAddr,
        150_000n,
        100_000n,
        now + 600,
        now,
        await signPaymasterSponsorship(sponsorSigner, sponsorHash)
      );
      sponsoredOp.signature = await signSmartSessionUserOp(
        sessionSigner,
        permissionId,
        await entryPoint.getUserOpHash(sponsoredOp)
      );

      await expect(entryPoint.handleOps([sponsoredOp], protocolOwner.address)).to.emit(
        paymaster,
        "GasSponsored"
      );

      const accruedEthFee = await paymaster.accumulatedFees(ethers.ZeroAddress);
      expect(accruedEthFee).to.be.gt(0n);

      const treasuryEthBefore = await ethers.provider.getBalance(treasury.address);
      await expect((paymaster.connect(protocolOwner) as Contract).withdrawFees(ethers.ZeroAddress))
        .to.emit(paymaster, "FeesWithdrawn")
        .withArgs(treasury.address, ethers.ZeroAddress, accruedEthFee);
      expect(await ethers.provider.getBalance(treasury.address)).to.equal(
        treasuryEthBefore + accruedEthFee
      );

      // 3. SmartSession transfer exceeding remaining SpendingLimitHook daily cap fails in execution
      const hugeTransfer = usdc.interface.encodeFunctionData("transfer", [
        recipient.address,
        ethers.parseUnits("1900", 6), // exceeds remaining ~1550 USDC daily limit
      ]);
      const overLimitOp = {
        sender: accountAddr,
        nonce: await entryPoint.getNonce(accountAddr, sessionNonceKey),
        initCode: "0x",
        callData: account.interface.encodeFunctionData("execute", [
          ERC7579_MODES.SINGLE_DEFAULT,
          encodeSingleExecution(usdcAddr, 0n, hugeTransfer),
        ]),
        accountGasLimits: packUint128Pair(450_000n, 450_000n),
        preVerificationGas: 50_000n,
        gasFees: packUint128Pair(1_000_000_000n, 2_000_000_000n),
        paymasterAndData: "0x",
        signature: "0x",
      };
      // Fund EntryPoint deposit so execute revert bubbles directly
      await entryPoint.depositTo(accountAddr, { value: ethers.parseEther("1") });
      overLimitOp.signature = await signSmartSessionUserOp(
        sessionSigner,
        permissionId,
        await entryPoint.getUserOpHash(overLimitOp)
      );
      await expect(
        entryPoint.handleOps([overLimitOp], protocolOwner.address)
      ).to.be.revertedWithCustomError(spendingHook, "SpendingLimitExceeded");
    });

    it("enforces Paymaster MAX_FEE_BPS cap and owner-only admin permissions", async function () {
      const { protocolOwner, attacker, paymaster, usdc } = await deployFullStackFixture();

      await expect(
        (paymaster.connect(protocolOwner) as Contract).setFeeBps(501)
      ).to.be.revertedWithCustomError(paymaster, "FeeTooHigh");

      await expect(
        (paymaster.connect(protocolOwner) as Contract).setTreasury(ethers.ZeroAddress)
      ).to.be.revertedWithCustomError(paymaster, "InvalidTreasury");

      await expect(
        (paymaster.connect(attacker) as Contract).setFeeBps(30)
      ).to.be.revertedWithCustomError(paymaster, "Unauthorized");

      await expect(
        (paymaster.connect(attacker) as Contract).setTreasury(attacker.address)
      ).to.be.revertedWithCustomError(paymaster, "Unauthorized");

      await expect(
        (paymaster.connect(attacker) as Contract).withdrawFees(await usdc.getAddress())
      ).to.be.revertedWithCustomError(paymaster, "Unauthorized");

      await expect(
        (paymaster.connect(protocolOwner) as Contract).withdrawFees(await usdc.getAddress())
      ).to.be.revertedWithCustomError(paymaster, "NoFeesToWithdraw");
    });
  });
});
