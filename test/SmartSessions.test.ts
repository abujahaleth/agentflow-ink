import { expect } from "chai";
import { ethers } from "hardhat";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import {
  ERC7579_MODES,
  ERC7579_MODULE_TYPES,
  buildTokenAgentSessionConfig,
  buildValidatorNonceKey,
  computePermissionId,
  encodeSingleExecution,
  encodeSmartSessionsInitData,
  packUint128Pair,
  signSmartSessionUserOp,
} from "../sdk";

describe("SmartSessions Validator (Target, 0xa9059cbb / 0x095ea7b3, Usage Limits & Hard Expiry)", function () {
  async function deploySessionFixture() {
    const [deployer, owner, sessionSigner, recipient, spender, attacker] = await ethers.getSigners();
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

    const targetToken = await (await ethers.getContractFactory("AgentFlowSuperchainERC20")).deploy(
      "Ink USDC",
      "USDC",
      6,
      ethers.ZeroAddress
    );
    const otherToken = await (await ethers.getContractFactory("AgentFlowSuperchainERC20")).deploy(
      "Unauthorized Token",
      "BAD",
      6,
      ethers.ZeroAddress
    );

    const now = await time.latest();
    const validAfter = now;
    const validUntil = now + 3600; // 1 hour hard expiry
    const sessionSalt = ethers.id("agent-session-v1");

    const sessionConfig = buildTokenAgentSessionConfig({
      sessionKey: sessionSigner.address,
      salt: sessionSalt,
      targetToken: await targetToken.getAddress(),
      maxTotalUses: 3,
      maxTransferUses: 2,
      maxApproveUses: 1,
      validAfter,
      validUntil,
    });

    const salt = ethers.id("session-account-1");
    const ecdsaInit = ethers.solidityPacked(["address"], [owner.address]);
    const sessionsInit = encodeSmartSessionsInitData([sessionConfig]);

    const predicted = await factory["getAddress(bytes32,address,bytes)"](
      salt,
      await ecdsaValidator.getAddress(),
      ecdsaInit
    );
    await factory.createAccount(salt, await ecdsaValidator.getAddress(), ecdsaInit, [
      {
        moduleTypeId: ERC7579_MODULE_TYPES.VALIDATOR,
        module: await smartSessions.getAddress(),
        initData: sessionsInit,
      },
    ]);

    const account = await ethers.getContractAt("AgentFlowAccount", predicted);
    await entryPoint.depositTo(predicted, { value: ethers.parseEther("2") });
    await targetToken.mint(predicted, ethers.parseUnits("10000", 6));
    await otherToken.mint(predicted, ethers.parseUnits("10000", 6));

    const permissionId = computePermissionId(
      chainId,
      await smartSessions.getAddress(),
      predicted,
      sessionSigner.address,
      sessionSalt
    );

    const sessionNonceKey = buildValidatorNonceKey(await smartSessions.getAddress(), 0);

    async function buildSignedSessionOp(callData: string, signer = sessionSigner) {
      const nonce = await entryPoint.getNonce(predicted, sessionNonceKey);
      const op = {
        sender: predicted,
        nonce,
        initCode: "0x",
        callData,
        accountGasLimits: packUint128Pair(400_000n, 400_000n),
        preVerificationGas: 50_000n,
        gasFees: packUint128Pair(1_000_000_000n, 2_000_000_000n),
        paymasterAndData: "0x",
        signature: "0x",
      };
      const opHash = await entryPoint.getUserOpHash(op);
      op.signature = await signSmartSessionUserOp(signer, permissionId, opHash);
      return op;
    }

    return {
      owner,
      sessionSigner,
      recipient,
      spender,
      attacker,
      entryPoint,
      account,
      smartSessions,
      targetToken,
      otherToken,
      permissionId,
      validAfter,
      validUntil,
      buildSignedSessionOp,
    };
  }

  it("allows ERC-20 transfer (0xa9059cbb) and approve (0x095ea7b3) and enforces per-action & total usage limits", async function () {
    const {
      owner,
      recipient,
      spender,
      entryPoint,
      account,
      smartSessions,
      targetToken,
      permissionId,
      buildSignedSessionOp,
    } = await deploySessionFixture();

    // 1. approve (0x095ea7b3) - 1st approve succeeds (maxApproveUses = 1)
    const approveData = targetToken.interface.encodeFunctionData("approve", [
      spender.address,
      ethers.parseUnits("500", 6),
    ]);
    const op1 = await buildSignedSessionOp(
      account.interface.encodeFunctionData("execute", [
        ERC7579_MODES.SINGLE_DEFAULT,
        encodeSingleExecution(await targetToken.getAddress(), 0n, approveData),
      ])
    );
    await entryPoint.handleOps([op1], owner.address);
    expect(await targetToken.allowance(await account.getAddress(), spender.address)).to.equal(
      ethers.parseUnits("500", 6)
    );

    // 2nd approve MUST fail because maxApproveUses == 1
    const op2FailApprove = await buildSignedSessionOp(
      account.interface.encodeFunctionData("execute", [
        ERC7579_MODES.SINGLE_DEFAULT,
        encodeSingleExecution(await targetToken.getAddress(), 0n, approveData),
      ])
    );
    await expect(entryPoint.handleOps([op2FailApprove], owner.address)).to.be.revertedWithCustomError(
      entryPoint,
      "FailedOp"
    );

    // 2. transfer (0xa9059cbb) - 1st and 2nd transfers succeed (total uses = 2 and 3)
    const transferData = targetToken.interface.encodeFunctionData("transfer", [
      recipient.address,
      ethers.parseUnits("100", 6),
    ]);
    for (let i = 0; i < 2; i++) {
      const opTransfer = await buildSignedSessionOp(
        account.interface.encodeFunctionData("execute", [
          ERC7579_MODES.SINGLE_DEFAULT,
          encodeSingleExecution(await targetToken.getAddress(), 0n, transferData),
        ])
      );
      await entryPoint.handleOps([opTransfer], owner.address);
    }

    expect(await targetToken.balanceOf(recipient.address)).to.equal(ethers.parseUnits("200", 6));
    const stored = await smartSessions.getSession(await account.getAddress(), permissionId);
    expect(stored.usedCount).to.equal(3n);

    // 4th op MUST fail because maxTotalUses (3) is exhausted
    const opExhausted = await buildSignedSessionOp(
      account.interface.encodeFunctionData("execute", [
        ERC7579_MODES.SINGLE_DEFAULT,
        encodeSingleExecution(await targetToken.getAddress(), 0n, transferData),
      ])
    );
    await expect(entryPoint.handleOps([opExhausted], owner.address)).to.be.revertedWithCustomError(
      entryPoint,
      "FailedOp"
    );
  });

  it("blocks unauthorized target contracts, unauthorized selectors, delegatecall, and module admin escalation", async function () {
    const { owner, recipient, entryPoint, account, targetToken, otherToken, buildSignedSessionOp } =
      await deploySessionFixture();

    // A. Unauthorized target contract (otherToken)
    const otherTransfer = otherToken.interface.encodeFunctionData("transfer", [
      recipient.address,
      ethers.parseUnits("10", 6),
    ]);
    const badTargetOp = await buildSignedSessionOp(
      account.interface.encodeFunctionData("execute", [
        ERC7579_MODES.SINGLE_DEFAULT,
        encodeSingleExecution(await otherToken.getAddress(), 0n, otherTransfer),
      ])
    );
    await expect(entryPoint.handleOps([badTargetOp], owner.address)).to.be.revertedWithCustomError(
      entryPoint,
      "FailedOp"
    );

    // B. Unauthorized selector on allowed target (transferFrom 0x23b872dd)
    const transferFromData = targetToken.interface.encodeFunctionData("transferFrom", [
      await account.getAddress(),
      recipient.address,
      ethers.parseUnits("10", 6),
    ]);
    const badSelectorOp = await buildSignedSessionOp(
      account.interface.encodeFunctionData("execute", [
        ERC7579_MODES.SINGLE_DEFAULT,
        encodeSingleExecution(await targetToken.getAddress(), 0n, transferFromData),
      ])
    );
    await expect(entryPoint.handleOps([badSelectorOp], owner.address)).to.be.revertedWithCustomError(
      entryPoint,
      "FailedOp"
    );

    // C. Privilege escalation: session key attempting to call installModule directly
    const adminEscalationOp = await buildSignedSessionOp(
      account.interface.encodeFunctionData("uninstallModule", [1, await targetToken.getAddress(), "0x"])
    );
    await expect(
      entryPoint.handleOps([adminEscalationOp], owner.address)
    ).to.be.revertedWithCustomError(entryPoint, "FailedOp");

    // D. Delegatecall blocked for session keys
    const delegateOp = await buildSignedSessionOp(
      account.interface.encodeFunctionData("execute", [
        ERC7579_MODES.DELEGATECALL_DEFAULT,
        ethers.solidityPacked(["address", "bytes"], [await targetToken.getAddress(), "0x12345678"]),
      ])
    );
    await expect(entryPoint.handleOps([delegateOp], owner.address)).to.be.revertedWithCustomError(
      entryPoint,
      "FailedOp"
    );
  });

  it("enforces hard expiry (validUntil) and supports immediate session revocation", async function () {
    const {
      owner,
      recipient,
      entryPoint,
      account,
      smartSessions,
      targetToken,
      permissionId,
      validUntil,
      buildSignedSessionOp,
    } = await deploySessionFixture();

    const transferData = targetToken.interface.encodeFunctionData("transfer", [
      recipient.address,
      ethers.parseUnits("50", 6),
    ]);

    // Warp past hard expiry
    await time.increaseTo(validUntil + 5);

    const expiredOp = await buildSignedSessionOp(
      account.interface.encodeFunctionData("execute", [
        ERC7579_MODES.SINGLE_DEFAULT,
        encodeSingleExecution(await targetToken.getAddress(), 0n, transferData),
      ])
    );
    await expect(entryPoint.handleOps([expiredOp], owner.address)).to.be.revertedWithCustomError(
      entryPoint,
      "FailedOp"
    );

    // Now test explicit revocation by owner on a fresh session
    const now = await time.latest();
    const newSalt = ethers.id("revocable-session");
    const enableCall = smartSessions.interface.encodeFunctionData("enableTokenAgentSession", [
      (await ethers.getSigners())[2].address,
      newSalt,
      await targetToken.getAddress(),
      5,
      5,
      2,
      now,
      now + 3600,
    ]);
    const ownerEnableOp = {
      sender: await account.getAddress(),
      nonce: await entryPoint.getNonce(await account.getAddress(), 0),
      initCode: "0x",
      callData: account.interface.encodeFunctionData("execute", [
        ERC7579_MODES.SINGLE_DEFAULT,
        encodeSingleExecution(await smartSessions.getAddress(), 0n, enableCall),
      ]),
      accountGasLimits: packUint128Pair(400_000n, 400_000n),
      preVerificationGas: 50_000n,
      gasFees: packUint128Pair(1_000_000_000n, 2_000_000_000n),
      paymasterAndData: "0x",
      signature: "0x",
    };
    ownerEnableOp.signature = await owner.signMessage(
      ethers.getBytes(await entryPoint.getUserOpHash(ownerEnableOp))
    );
    await entryPoint.handleOps([ownerEnableOp], owner.address);

    const revokeCall = smartSessions.interface.encodeFunctionData("revokeSession", [permissionId]);
    const ownerRevokeOp = {
      sender: await account.getAddress(),
      nonce: await entryPoint.getNonce(await account.getAddress(), 0),
      initCode: "0x",
      callData: account.interface.encodeFunctionData("execute", [
        ERC7579_MODES.SINGLE_DEFAULT,
        encodeSingleExecution(await smartSessions.getAddress(), 0n, revokeCall),
      ]),
      accountGasLimits: packUint128Pair(400_000n, 400_000n),
      preVerificationGas: 50_000n,
      gasFees: packUint128Pair(1_000_000_000n, 2_000_000_000n),
      paymasterAndData: "0x",
      signature: "0x",
    };
    ownerRevokeOp.signature = await owner.signMessage(
      ethers.getBytes(await entryPoint.getUserOpHash(ownerRevokeOp))
    );
    await entryPoint.handleOps([ownerRevokeOp], owner.address);

    const revokedState = await smartSessions.getSession(await account.getAddress(), permissionId);
    expect(revokedState.revoked).to.equal(true);
    expect(revokedState.active).to.equal(false);
  });
});
