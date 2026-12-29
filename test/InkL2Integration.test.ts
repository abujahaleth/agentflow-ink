import { expect } from "chai";
import { ethers, network } from "hardhat";
import { Contract } from "ethers";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import {
  ERC7579_MODES,
  ERC7579_MODULE_TYPES,
  INK_MAINNET,
  INK_PREDEPLOYS,
  INK_SEPOLIA,
  encodeERC20PaymasterData,
  encodeSingleExecution,
  encodeSpendingLimitInitData,
  encodeSponsoredPaymasterData,
  getInkNetwork,
  getInkPaymasterContext,
  packUint128Pair,
  signEIP7702AuthorizationDigest,
  signPaymasterSponsorship,
} from "../sdk";

describe("Ink L2 Integration (Mainnet 57073 / Sepolia 763373, Ink Paymaster, EIP-7702 & SuperchainERC20)", function () {
  it("exposes verified Ink Mainnet (57073) & Ink Sepolia (763373) configurations via SDK", function () {
    const mainnet = getInkNetwork(57073);
    const sepolia = getInkNetwork(763373);

    expect(mainnet.chainId).to.equal(57073);
    expect(mainnet.entryPointV08).to.equal("0x4337084D9E255Ff0702461CF8895CE9E3b5Ff108");
    expect(mainnet.inkPublicPaymaster).to.equal("0xFd1Ee688E0aC5905c28a0b99316E451beEc650d0");
    expect(mainnet.predeploys.superchainTokenBridge).to.equal(
      "0x4200000000000000000000000000000000000028"
    );

    expect(sepolia.chainId).to.equal(763373);
    expect(sepolia.predeploys.weth).to.equal(INK_PREDEPLOYS.WETH);
    expect(getInkPaymasterContext(57073).canonicalPaymaster).to.equal(
      INK_MAINNET.inkPublicPaymaster
    );
    expect(getInkPaymasterContext(763373).simple7702Delegate).to.equal(
      INK_SEPOLIA.simple7702Delegate
    );
  });

  it("supports InkPaymasterAdapter in both Gasless Sponsored mode and ERC-20 Stablecoin Gas mode", async function () {
    const [deployer, owner, sponsorSigner, treasury, operator, recipient] =
      await ethers.getSigners();

    const entryPoint = await (await ethers.getContractFactory("MockEntryPoint")).deploy();
    const accountImpl = await (await ethers.getContractFactory("AgentFlowAccount")).deploy(
      await entryPoint.getAddress()
    );
    const factory = await (await ethers.getContractFactory("AgentFlowAccountFactory")).deploy(
      await accountImpl.getAddress()
    );
    const ecdsaValidator = await (await ethers.getContractFactory("ECDSAValidator")).deploy();
    const liquidityExecutor = await (await ethers.getContractFactory("LiquidityGasExecutor")).deploy(
      treasury.address,
      20 // 0.20% protocol fee
    );

    const paymaster = await (await ethers.getContractFactory("InkPaymasterAdapter")).deploy(
      await entryPoint.getAddress(),
      sponsorSigner.address,
      treasury.address,
      20 // 0.20% protocol fee
    );

    // Fund Paymaster on EntryPoint (Account itself has ZERO ETH!)
    await paymaster.deposit({ value: ethers.parseEther("5") });

    const usdc = await (await ethers.getContractFactory("AgentFlowSuperchainERC20")).deploy(
      "Ink USDC",
      "USDC",
      6,
      ethers.ZeroAddress
    );

    // Configure USDC as gas token: 3,000 USDC per 1 ETH, 5% (500 bps) markup
    await paymaster.configureGasToken(
      await usdc.getAddress(),
      true,
      ethers.parseUnits("3000", 6),
      500
    );

    const salt = ethers.id("ink-paymaster-account");
    const ecdsaInit = ethers.solidityPacked(["address"], [owner.address]);
    const executorInit = ethers.AbiCoder.defaultAbiCoder().encode(
      ["tuple(address operator, address superchainBridge, address paymaster, uint256 maxSingleBridgeAmount)"],
      [
        {
          operator: operator.address,
          superchainBridge: ethers.ZeroAddress,
          paymaster: await paymaster.getAddress(),
          maxSingleBridgeAmount: 0n,
        },
      ]
    );

    const predicted = await factory["getAddress(bytes32,address,bytes)"](
      salt,
      await ecdsaValidator.getAddress(),
      ecdsaInit
    );
    await factory.createAccount(salt, await ecdsaValidator.getAddress(), ecdsaInit, [
      {
        moduleTypeId: ERC7579_MODULE_TYPES.EXECUTOR,
        module: await liquidityExecutor.getAddress(),
        initData: executorInit,
      },
    ]);
    const account = await ethers.getContractAt("AgentFlowAccount", predicted);
    await usdc.mint(predicted, ethers.parseUnits("1000", 6));

    // Confirm smart account holds 0 ETH and 0 EntryPoint deposit
    expect(await ethers.provider.getBalance(predicted)).to.equal(0n);
    expect(await entryPoint.balanceOf(predicted)).to.equal(0n);

    // --- A. Sponsored (Gasless) UserOperation ---
    const now = await time.latest();
    const validAfter = now;
    const validUntil = now + 600;

    const transferCall = usdc.interface.encodeFunctionData("transfer", [
      recipient.address,
      ethers.parseUnits("100", 6),
    ]);
    const sponsoredOp = {
      sender: predicted,
      nonce: await entryPoint.getNonce(predicted, 0),
      initCode: "0x",
      callData: account.interface.encodeFunctionData("execute", [
        ERC7579_MODES.SINGLE_DEFAULT,
        encodeSingleExecution(await usdc.getAddress(), 0n, transferCall),
      ]),
      accountGasLimits: packUint128Pair(400_000n, 400_000n),
      preVerificationGas: 50_000n,
      gasFees: packUint128Pair(1_000_000_000n, 2_000_000_000n),
      paymasterAndData: "0x",
      signature: "0x",
    };

    const sponsorHash = await paymaster.getSponsorHash(sponsoredOp, validUntil, validAfter);
    const sponsorSig = await signPaymasterSponsorship(sponsorSigner, sponsorHash);
    sponsoredOp.paymasterAndData = encodeSponsoredPaymasterData(
      await paymaster.getAddress(),
      150_000n,
      100_000n,
      validUntil,
      validAfter,
      sponsorSig
    );

    const sponsoredOpHash = await entryPoint.getUserOpHash(sponsoredOp);
    sponsoredOp.signature = await owner.signMessage(ethers.getBytes(sponsoredOpHash));

    await expect(entryPoint.handleOps([sponsoredOp], deployer.address)).to.emit(
      paymaster,
      "GasSponsored"
    );
    expect(await usdc.balanceOf(recipient.address)).to.equal(ethers.parseUnits("100", 6));

    // --- B. ERC-20 Stablecoin Gas Mode (USDC reimbursement via LiquidityGasExecutor approval) ---
    await (liquidityExecutor.connect(operator) as Contract).approvePaymasterGasToken(
      predicted,
      await usdc.getAddress(),
      ethers.parseUnits("100", 6)
    );

    const transferCall2 = usdc.interface.encodeFunctionData("transfer", [
      recipient.address,
      ethers.parseUnits("50", 6),
    ]);
    const erc20GasOp = {
      sender: predicted,
      nonce: await entryPoint.getNonce(predicted, 0),
      initCode: "0x",
      callData: account.interface.encodeFunctionData("execute", [
        ERC7579_MODES.SINGLE_DEFAULT,
        encodeSingleExecution(await usdc.getAddress(), 0n, transferCall2),
      ]),
      accountGasLimits: packUint128Pair(400_000n, 400_000n),
      preVerificationGas: 50_000n,
      gasFees: packUint128Pair(1_000_000_000n, 2_000_000_000n),
      paymasterAndData: encodeERC20PaymasterData(
        await paymaster.getAddress(),
        150_000n,
        150_000n,
        await usdc.getAddress()
      ),
      signature: "0x",
    };

    const erc20OpHash = await entryPoint.getUserOpHash(erc20GasOp);
    erc20GasOp.signature = await owner.signMessage(ethers.getBytes(erc20OpHash));

    await expect(entryPoint.handleOps([erc20GasOp], deployer.address)).to.emit(
      paymaster,
      "GasPaidInERC20"
    );
    expect(await usdc.balanceOf(recipient.address)).to.equal(ethers.parseUnits("150", 6));
    expect(await usdc.balanceOf(treasury.address)).to.be.gt(0n);
  });

  it("supports EIP-7702 authorization digest verification, designator detection & EOA self-bootstrap", async function () {
    const [deployer] = await ethers.getSigners();
    const entryPoint = await (await ethers.getContractFactory("MockEntryPoint")).deploy();
    const accountImpl = await (await ethers.getContractFactory("AgentFlowAccount")).deploy(
      await entryPoint.getAddress()
    );
    const ecdsaValidator = await (await ethers.getContractFactory("ECDSAValidator")).deploy();
    const smartSessions = await (await ethers.getContractFactory("SmartSessionsValidator")).deploy();
    const liquidityExecutor = await (await ethers.getContractFactory("LiquidityGasExecutor")).deploy(
      deployer.address,
      20
    );
    const callbackFallback = await (await ethers.getContractFactory("AgentCallbackFallback")).deploy();
    const spendingHook = await (await ethers.getContractFactory("SpendingLimitHook")).deploy();
    const helper = await (await ethers.getContractFactory("EIP7702DelegationHelper")).deploy();

    // 1. Verify EIP-7702 authorization digest & raw secp256k1 recovery for Ink Mainnet (57073)
    const eoaWallet = ethers.Wallet.createRandom();
    const implAddress = await accountImpl.getAddress();
    const authDigest = await helper.computeAuthorizationDigest(57073, implAddress, 0);
    const rawSig = await signEIP7702AuthorizationDigest(eoaWallet.signingKey, authDigest);

    const [recoveredAuthority, isValid] = await helper.recoverAuthorizationSigner(
      57073,
      implAddress,
      0,
      rawSig
    );
    expect(isValid).to.equal(true);
    expect(recoveredAuthority).to.equal(eoaWallet.address);

    // 2. Simulate EIP-7702 delegation designator `0xef0100 || implAddress` (23 bytes) on-chain
    const designatorBytecode = ethers.solidityPacked(["bytes3", "address"], ["0xef0100", implAddress]);
    await network.provider.send("hardhat_setCode", [eoaWallet.address, designatorBytecode]);

    const [isDelegated, detectedImpl] = await helper.getDelegatedImplementation(eoaWallet.address);
    expect(isDelegated).to.equal(true);
    expect(detectedImpl).to.equal(implAddress);
    expect(await helper.isDelegatedToAgentFlow(eoaWallet.address, implAddress)).to.equal(true);

    // 3. Simulate executing atomic EIP-7702 bootstrap directly on an account instance
    const profileSelector = callbackFallback.interface.getFunction("getAgentProfile")!.selector;
    const bootstrapCalldata = await helper.buildFullBootstrapCalldata(
      await ecdsaValidator.getAddress(),
      "0x", // empty initData => EIP-7702 EOA owns itself!
      await smartSessions.getAddress(),
      "0x",
      await liquidityExecutor.getAddress(),
      "0x",
      await callbackFallback.getAddress(),
      ethers.AbiCoder.defaultAbiCoder().encode(
        ["bytes4", "bytes1", "bytes"],
        [profileSelector, "0xfe", "0x"]
      ),
      await spendingHook.getAddress(),
      encodeSpendingLimitInitData({
        whitelistEnabled: false,
        whitelistedTargets: [],
        whitelistedRecipients: [],
        tokenLimits: [],
      })
    );

    const standaloneAccount = await (await ethers.getContractFactory("AgentFlowAccount")).deploy(
      await entryPoint.getAddress()
    );
    await deployer.sendTransaction({
      to: await standaloneAccount.getAddress(),
      data: bootstrapCalldata,
    });

    expect(await standaloneAccount.isAccountInitialized()).to.equal(true);
    expect(await ecdsaValidator.owners(await standaloneAccount.getAddress())).to.equal(
      await standaloneAccount.getAddress()
    );
    expect(
      await standaloneAccount.isModuleInstalled(1, await smartSessions.getAddress(), "0x")
    ).to.equal(true);
    expect(
      await standaloneAccount.isModuleInstalled(2, await liquidityExecutor.getAddress(), "0x")
    ).to.equal(true);
    expect(
      await standaloneAccount.isModuleInstalled(4, await spendingHook.getAddress(), "0x")
    ).to.equal(true);
  });

  it("bridges SuperchainERC20 (ERC-7802) liquidity autonomously via LiquidityGasExecutor", async function () {
    const [deployer, owner, operator, destinationAgent, outsider] = await ethers.getSigners();

    const entryPoint = await (await ethers.getContractFactory("MockEntryPoint")).deploy();
    const accountImpl = await (await ethers.getContractFactory("AgentFlowAccount")).deploy(
      await entryPoint.getAddress()
    );
    const factory = await (await ethers.getContractFactory("AgentFlowAccountFactory")).deploy(
      await accountImpl.getAddress()
    );
    const ecdsaValidator = await (await ethers.getContractFactory("ECDSAValidator")).deploy();
    const liquidityExecutor = await (await ethers.getContractFactory("LiquidityGasExecutor")).deploy(
      deployer.address,
      20 // 0.20% protocol fee
    );
    const mockBridge = await (await ethers.getContractFactory("MockSuperchainTokenBridge")).deploy();

    const afUsd = await (await ethers.getContractFactory("AgentFlowSuperchainERC20")).deploy(
      "AgentFlow Superchain USD",
      "afUSD",
      6,
      await mockBridge.getAddress()
    );

    // Verify ERC-7802 interface detection & bridge-only access control
    const ierc7802Id = "0x33331994"; // crosschainMint ^ crosschainBurn
    expect(await afUsd.supportsInterface(ierc7802Id)).to.equal(true);
    await expect(
      (afUsd.connect(outsider) as Contract).crosschainMint(outsider.address, 100n)
    ).to.be.revertedWithCustomError(afUsd, "UnauthorizedBridge");

    const salt = ethers.id("superchain-agent-1");
    const ecdsaInit = ethers.solidityPacked(["address"], [owner.address]);
    const executorInit = ethers.AbiCoder.defaultAbiCoder().encode(
      ["tuple(address operator, address superchainBridge, address paymaster, uint256 maxSingleBridgeAmount)"],
      [
        {
          operator: operator.address,
          superchainBridge: await mockBridge.getAddress(),
          paymaster: ethers.ZeroAddress,
          maxSingleBridgeAmount: ethers.parseUnits("2000", 6),
        },
      ]
    );

    const predicted = await factory["getAddress(bytes32,address,bytes)"](
      salt,
      await ecdsaValidator.getAddress(),
      ecdsaInit
    );
    await factory.createAccount(salt, await ecdsaValidator.getAddress(), ecdsaInit, [
      {
        moduleTypeId: ERC7579_MODULE_TYPES.EXECUTOR,
        module: await liquidityExecutor.getAddress(),
        initData: executorInit,
      },
    ]);

    await afUsd.mint(predicted, ethers.parseUnits("3000", 6));

    // Exceeding executor maxSingleBridgeAmount reverts
    await expect(
      (liquidityExecutor.connect(operator) as Contract).bridgeSuperchainLiquidity(
        predicted,
        await afUsd.getAddress(),
        destinationAgent.address,
        ethers.parseUnits("2500", 6),
        57073 // Ink Mainnet
      )
    ).to.be.revertedWithCustomError(liquidityExecutor, "BridgeLimitExceeded");

    // Bridging 1,200 afUSD with 20 bps (0.20%) fee: 2.4 afUSD fee + 1,197.6 afUSD bridged
    await expect(
      (liquidityExecutor.connect(operator) as Contract).bridgeSuperchainLiquidity(
        predicted,
        await afUsd.getAddress(),
        destinationAgent.address,
        ethers.parseUnits("1200", 6),
        57073
      )
    ).to.emit(mockBridge, "SendERC20");

    expect(await afUsd.balanceOf(predicted)).to.equal(ethers.parseUnits("1800", 6));
    expect(await liquidityExecutor.accumulatedFees(await afUsd.getAddress())).to.equal(
      ethers.parseUnits("2.4", 6)
    );

    // Simulate destination SuperchainTokenBridge relaying & minting net bridged amount via IERC7802.crosschainMint
    await expect(
      mockBridge.relayERC20(
        await afUsd.getAddress(),
        predicted,
        destinationAgent.address,
        ethers.parseUnits("1197.6", 6)
      )
    ).to.emit(afUsd, "CrosschainMint");

    expect(await afUsd.balanceOf(destinationAgent.address)).to.equal(ethers.parseUnits("1197.6", 6));
  });
});
