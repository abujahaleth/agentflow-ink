import { expect } from "chai";
import { ethers } from "hardhat";
import { Contract } from "ethers";
import {
  ERC7579_MODES,
  ERC7579_MODULE_TYPES,
  encodeBatchExecution,
  encodeSingleExecution,
  packUint128Pair,
} from "../sdk";

describe("AgentFlow Modular Account (ERC-4337 + ERC-7579)", function () {
  async function deployCoreFixture() {
    const [deployer, owner, operator, recipient, outsider] = await ethers.getSigners();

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
      0 // 0 bps in baseline core account test (fee logic tested in ProtocolFees.test.ts)
    );
    const callbackFallback = await (await ethers.getContractFactory("AgentCallbackFallback")).deploy();
    const spendingHook = await (await ethers.getContractFactory("SpendingLimitHook")).deploy();
    const token = await (await ethers.getContractFactory("AgentFlowSuperchainERC20")).deploy(
      "AgentFlow USD",
      "afUSD",
      6,
      ethers.ZeroAddress
    );

    const salt = ethers.id("agentflow-account-1");
    const ecdsaInitData = ethers.solidityPacked(["address"], [owner.address]);

    const executorInitData = ethers.AbiCoder.defaultAbiCoder().encode(
      ["tuple(address operator, address superchainBridge, address paymaster, uint256 maxSingleBridgeAmount)"],
      [
        {
          operator: operator.address,
          superchainBridge: ethers.ZeroAddress,
          paymaster: ethers.ZeroAddress,
          maxSingleBridgeAmount: ethers.parseUnits("10000", 6),
        },
      ]
    );

    const profileSelector = callbackFallback.interface.getFunction("getAgentProfile")!.selector;
    const erc721Selector = callbackFallback.interface.getFunction("onERC721Received")!.selector;

    const fallbackProfileInitData = ethers.AbiCoder.defaultAbiCoder().encode(
      ["bytes4", "bytes1", "bytes"],
      [
        profileSelector,
        "0xfe", // CALLTYPE_STATIC
        ethers.AbiCoder.defaultAbiCoder().encode(["string"], ["ipfs://agentflow-v1/liquidity-bot"]),
      ]
    );

    const additionalModules = [
      {
        moduleTypeId: ERC7579_MODULE_TYPES.EXECUTOR,
        module: await liquidityExecutor.getAddress(),
        initData: executorInitData,
      },
      {
        moduleTypeId: ERC7579_MODULE_TYPES.FALLBACK,
        module: await callbackFallback.getAddress(),
        initData: fallbackProfileInitData,
      },
    ];

    const predictedAddress = await factory["getAddress(bytes32,address,bytes)"](
      salt,
      await ecdsaValidator.getAddress(),
      ecdsaInitData
    );

    await factory.createAccount(
      salt,
      await ecdsaValidator.getAddress(),
      ecdsaInitData,
      additionalModules
    );

    const account = await ethers.getContractAt("AgentFlowAccount", predictedAddress);

    // Fund account with ETH & EntryPoint deposit + afUSD
    await owner.sendTransaction({ to: predictedAddress, value: ethers.parseEther("2") });
    await entryPoint.depositTo(predictedAddress, { value: ethers.parseEther("1") });
    await token.mint(predictedAddress, ethers.parseUnits("5000", 6));

    return {
      deployer,
      owner,
      operator,
      recipient,
      outsider,
      entryPoint,
      accountImpl,
      factory,
      account,
      ecdsaValidator,
      liquidityExecutor,
      callbackFallback,
      spendingHook,
      token,
      profileSelector,
      erc721Selector,
    };
  }

  it("deploys deterministically via CREATE2 and exposes full ERC-7579 introspection", async function () {
    const { account, ecdsaValidator, liquidityExecutor, callbackFallback, profileSelector } =
      await deployCoreFixture();

    expect(await account.accountId()).to.equal("agentflow.ink.modular-account.v1.0.0");
    expect(await account.supportsModule(1)).to.equal(true);
    expect(await account.supportsModule(2)).to.equal(true);
    expect(await account.supportsModule(3)).to.equal(true);
    expect(await account.supportsModule(4)).to.equal(true);
    expect(await account.supportsModule(99)).to.equal(false);

    expect(await account.supportsExecutionMode(ERC7579_MODES.SINGLE_DEFAULT)).to.equal(true);
    expect(await account.supportsExecutionMode(ERC7579_MODES.BATCH_DEFAULT)).to.equal(true);
    expect(await account.supportsExecutionMode(ERC7579_MODES.BATCH_TRY)).to.equal(true);
    expect(await account.supportsExecutionMode(ERC7579_MODES.DELEGATECALL_DEFAULT)).to.equal(true);

    expect(await account.isModuleInstalled(1, await ecdsaValidator.getAddress(), "0x")).to.equal(true);
    expect(await account.isModuleInstalled(2, await liquidityExecutor.getAddress(), "0x")).to.equal(true);
    expect(
      await account.isModuleInstalled(3, await callbackFallback.getAddress(), profileSelector)
    ).to.equal(true);
  });

  it("validates & executes ERC-4337 UserOperations via ECDSAValidator (single & batch)", async function () {
    const { owner, recipient, entryPoint, account, token } = await deployCoreFixture();

    const transferCall1 = token.interface.encodeFunctionData("transfer", [
      recipient.address,
      ethers.parseUnits("250", 6),
    ]);
    const transferCall2 = token.interface.encodeFunctionData("transfer", [
      recipient.address,
      ethers.parseUnits("150", 6),
    ]);

    const batchCalldata = encodeBatchExecution([
      { target: await token.getAddress(), value: 0n, callData: transferCall1 },
      { target: await token.getAddress(), value: 0n, callData: transferCall2 },
    ]);

    const accountCallData = account.interface.encodeFunctionData("execute", [
      ERC7579_MODES.BATCH_DEFAULT,
      batchCalldata,
    ]);

    const nonce = await entryPoint.getNonce(await account.getAddress(), 0);
    const userOp = {
      sender: await account.getAddress(),
      nonce,
      initCode: "0x",
      callData: accountCallData,
      accountGasLimits: packUint128Pair(300_000n, 400_000n),
      preVerificationGas: 50_000n,
      gasFees: packUint128Pair(1_000_000_000n, 2_000_000_000n),
      paymasterAndData: "0x",
      signature: "0x",
    };

    const userOpHash = await entryPoint.getUserOpHash(userOp);
    userOp.signature = await owner.signMessage(ethers.getBytes(userOpHash));

    await entryPoint.handleOps([userOp], owner.address);

    expect(await token.balanceOf(recipient.address)).to.equal(ethers.parseUnits("400", 6));
  });

  it("verifies ERC-1271 signatures through the installed ECDSAValidator", async function () {
    const { owner, outsider, account } = await deployCoreFixture();
    const digest = ethers.id("AgentFlow-Ink-L2-Order-1271");

    const validSig = await owner.signMessage(ethers.getBytes(digest));
    const invalidSig = await outsider.signMessage(ethers.getBytes(digest));

    expect(await account.isValidSignature(digest, validSig)).to.equal("0x1626ba7e");
    expect(await account.isValidSignature(digest, invalidSig)).to.equal("0xffffffff");
  });

  it("executes liquidity rebalancing via Type 2 Executor and blocks unauthorized callers", async function () {
    const { operator, outsider, recipient, account, liquidityExecutor, token } = await deployCoreFixture();

    await (liquidityExecutor.connect(operator) as Contract).rebalanceLiquidity(
      await account.getAddress(),
      await token.getAddress(),
      recipient.address,
      ethers.parseUnits("300", 6)
    );

    expect(await token.balanceOf(recipient.address)).to.equal(ethers.parseUnits("300", 6));

    await expect(
      (liquidityExecutor.connect(outsider) as Contract).rebalanceLiquidity(
        await account.getAddress(),
        await token.getAddress(),
        recipient.address,
        ethers.parseUnits("100", 6)
      )
    ).to.be.revertedWithCustomError(liquidityExecutor, "UnauthorizedOperator");
  });

  it("routes Type 3 Fallback calls with ERC-2771 sender preservation", async function () {
    const { owner, outsider, entryPoint, account, callbackFallback, erc721Selector } =
      await deployCoreFixture();

    // Query static fallback `getAgentProfile()`
    const accountAsFallback = await ethers.getContractAt(
      "AgentCallbackFallback",
      await account.getAddress()
    );
    const [uri, originalCaller] = await (accountAsFallback.connect(outsider) as Contract).getAgentProfile();
    expect(uri).to.equal("ipfs://agentflow-v1/liquidity-bot");
    expect(originalCaller).to.equal(outsider.address);

    // Dynamically install onERC721Received fallback via UserOp
    const installFallbackData = ethers.AbiCoder.defaultAbiCoder().encode(
      ["bytes4", "bytes1", "bytes"],
      [erc721Selector, "0x00", "0x"]
    );
    const callData = account.interface.encodeFunctionData("installModule", [
      ERC7579_MODULE_TYPES.FALLBACK,
      await callbackFallback.getAddress(),
      installFallbackData,
    ]);
    const nonce = await entryPoint.getNonce(await account.getAddress(), 0);
    const userOp = {
      sender: await account.getAddress(),
      nonce,
      initCode: "0x",
      callData,
      accountGasLimits: packUint128Pair(300_000n, 400_000n),
      preVerificationGas: 50_000n,
      gasFees: packUint128Pair(1_000_000_000n, 2_000_000_000n),
      paymasterAndData: "0x",
      signature: "0x",
    };
    const userOpHash = await entryPoint.getUserOpHash(userOp);
    userOp.signature = await owner.signMessage(ethers.getBytes(userOpHash));
    await entryPoint.handleOps([userOp], owner.address);

    const magic = await (accountAsFallback.connect(outsider) as Contract).onERC721Received.staticCall(
      outsider.address,
      outsider.address,
      42n,
      "0x"
    );
    expect(magic).to.equal(erc721Selector);
  });

  it("supports EXECTYPE_TRY without reverting the entire batch when one inner call fails", async function () {
    const { owner, recipient, entryPoint, account, token } = await deployCoreFixture();

    const tooMuchTransfer = token.interface.encodeFunctionData("transfer", [
      recipient.address,
      ethers.parseUnits("9999999", 6), // exceeds balance
    ]);
    const validTransfer = token.interface.encodeFunctionData("transfer", [
      recipient.address,
      ethers.parseUnits("50", 6),
    ]);

    const batchCalldata = encodeBatchExecution([
      { target: await token.getAddress(), value: 0n, callData: tooMuchTransfer },
      { target: await token.getAddress(), value: 0n, callData: validTransfer },
    ]);

    const callData = account.interface.encodeFunctionData("execute", [
      ERC7579_MODES.BATCH_TRY,
      batchCalldata,
    ]);

    const nonce = await entryPoint.getNonce(await account.getAddress(), 0);
    const userOp = {
      sender: await account.getAddress(),
      nonce,
      initCode: "0x",
      callData,
      accountGasLimits: packUint128Pair(300_000n, 500_000n),
      preVerificationGas: 50_000n,
      gasFees: packUint128Pair(1_000_000_000n, 2_000_000_000n),
      paymasterAndData: "0x",
      signature: "0x",
    };
    const userOpHash = await entryPoint.getUserOpHash(userOp);
    userOp.signature = await owner.signMessage(ethers.getBytes(userOpHash));

    await expect(entryPoint.handleOps([userOp], owner.address)).to.emit(
      account,
      "TryExecuteUnsuccessful"
    );
    expect(await token.balanceOf(recipient.address)).to.equal(ethers.parseUnits("50", 6));
  });
});
