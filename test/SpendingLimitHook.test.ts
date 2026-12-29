import { expect } from "chai";
import { ethers } from "hardhat";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import {
  ERC7579_MODES,
  ERC7579_MODULE_TYPES,
  NATIVE_ETH_TOKEN,
  encodeSingleExecution,
  encodeSpendingLimitInitData,
  packUint128Pair,
} from "../sdk";

describe("SpendingLimitHook (Period Caps, Whitelist Controls & postCheck Balance Delta)", function () {
  const ONE_DAY = 86_400;

  async function deployHookFixture() {
    const [deployer, owner, whitelistedRecipient, unwhitelistedRecipient, paymaster] =
      await ethers.getSigners();

    const entryPoint = await (await ethers.getContractFactory("MockEntryPoint")).deploy();
    const accountImpl = await (await ethers.getContractFactory("AgentFlowAccount")).deploy(
      await entryPoint.getAddress()
    );
    const factory = await (await ethers.getContractFactory("AgentFlowAccountFactory")).deploy(
      await accountImpl.getAddress()
    );

    const ecdsaValidator = await (await ethers.getContractFactory("ECDSAValidator")).deploy();
    const spendingHook = await (await ethers.getContractFactory("SpendingLimitHook")).deploy();
    const mockBridge = await (await ethers.getContractFactory("MockSuperchainTokenBridge")).deploy();

    const usdc = await (await ethers.getContractFactory("AgentFlowSuperchainERC20")).deploy(
      "Ink USDC",
      "USDC",
      6,
      await mockBridge.getAddress()
    );
    const rogueToken = await (await ethers.getContractFactory("AgentFlowSuperchainERC20")).deploy(
      "Rogue Token",
      "ROG",
      6,
      ethers.ZeroAddress
    );

    const hookInit = encodeSpendingLimitInitData({
      whitelistEnabled: true,
      whitelistedTargets: [
        await usdc.getAddress(),
        await mockBridge.getAddress(),
        whitelistedRecipient.address,
      ],
      whitelistedRecipients: [whitelistedRecipient.address, paymaster.address],
      tokenLimits: [
        {
          token: await usdc.getAddress(),
          limit: ethers.parseUnits("1000", 6), // 1,000 USDC / 24h
          periodDuration: ONE_DAY,
        },
        {
          token: NATIVE_ETH_TOKEN,
          limit: ethers.parseEther("0.5"), // 0.5 ETH / 24h
          periodDuration: ONE_DAY,
        },
      ],
    });

    const salt = ethers.id("hook-account-1");
    const ecdsaInit = ethers.solidityPacked(["address"], [owner.address]);
    const predicted = await factory["getAddress(bytes32,address,bytes)"](
      salt,
      await ecdsaValidator.getAddress(),
      ecdsaInit
    );

    await factory.createAccount(salt, await ecdsaValidator.getAddress(), ecdsaInit, [
      {
        moduleTypeId: ERC7579_MODULE_TYPES.HOOK,
        module: await spendingHook.getAddress(),
        initData: hookInit,
      },
    ]);

    const account = await ethers.getContractAt("AgentFlowAccount", predicted);

    await owner.sendTransaction({ to: predicted, value: ethers.parseEther("2") });
    await entryPoint.depositTo(predicted, { value: ethers.parseEther("2") });
    await usdc.mint(predicted, ethers.parseUnits("5000", 6));
    await rogueToken.mint(predicted, ethers.parseUnits("5000", 6));

    async function execAsOwner(mode: string, executionCalldata: string) {
      const nonce = await entryPoint.getNonce(predicted, 0);
      const op = {
        sender: predicted,
        nonce,
        initCode: "0x",
        callData: account.interface.encodeFunctionData("execute", [mode, executionCalldata]),
        accountGasLimits: packUint128Pair(400_000n, 500_000n),
        preVerificationGas: 50_000n,
        gasFees: packUint128Pair(1_000_000_000n, 2_000_000_000n),
        paymasterAndData: "0x",
        signature: "0x",
      };
      op.signature = await owner.signMessage(ethers.getBytes(await entryPoint.getUserOpHash(op)));
      return entryPoint.handleOps([op], owner.address);
    }

    return {
      owner,
      whitelistedRecipient,
      unwhitelistedRecipient,
      paymaster,
      entryPoint,
      account,
      spendingHook,
      mockBridge,
      usdc,
      rogueToken,
      execAsOwner,
    };
  }

  it("enforces period-based ERC-20 spending limits and resets cleanly after periodDuration elapses", async function () {
    const { whitelistedRecipient, account, spendingHook, usdc, execAsOwner } =
      await deployHookFixture();

    const transfer600 = usdc.interface.encodeFunctionData("transfer", [
      whitelistedRecipient.address,
      ethers.parseUnits("600", 6),
    ]);
    await execAsOwner(
      ERC7579_MODES.SINGLE_DEFAULT,
      encodeSingleExecution(await usdc.getAddress(), 0n, transfer600)
    );

    expect(
      await spendingHook.getRemainingAllowance(await account.getAddress(), await usdc.getAddress())
    ).to.equal(ethers.parseUnits("400", 6));

    // Attempting another 500 USDC (total 1,100 > 1,000 cap) MUST revert
    const transfer500 = usdc.interface.encodeFunctionData("transfer", [
      whitelistedRecipient.address,
      ethers.parseUnits("500", 6),
    ]);
    await expect(
      execAsOwner(
        ERC7579_MODES.SINGLE_DEFAULT,
        encodeSingleExecution(await usdc.getAddress(), 0n, transfer500)
      )
    ).to.be.revertedWithCustomError(spendingHook, "SpendingLimitExceeded");

    // Advance 24 hours -> period rolls over and full 1,000 USDC budget is available again
    await time.increase(ONE_DAY + 1);
    expect(
      await spendingHook.getRemainingAllowance(await account.getAddress(), await usdc.getAddress())
    ).to.equal(ethers.parseUnits("1000", 6));

    await execAsOwner(
      ERC7579_MODES.SINGLE_DEFAULT,
      encodeSingleExecution(await usdc.getAddress(), 0n, transfer500)
    );
    expect(await usdc.balanceOf(whitelistedRecipient.address)).to.equal(ethers.parseUnits("1100", 6));
  });

  it("enforces target and recipient whitelists and permits zero-amount approve revocations", async function () {
    const {
      whitelistedRecipient,
      unwhitelistedRecipient,
      paymaster,
      spendingHook,
      usdc,
      rogueToken,
      execAsOwner,
    } = await deployHookFixture();

    // Unwhitelisted target contract
    const rogueTransfer = rogueToken.interface.encodeFunctionData("transfer", [
      whitelistedRecipient.address,
      ethers.parseUnits("10", 6),
    ]);
    await expect(
      execAsOwner(
        ERC7579_MODES.SINGLE_DEFAULT,
        encodeSingleExecution(await rogueToken.getAddress(), 0n, rogueTransfer)
      )
    ).to.be.revertedWithCustomError(spendingHook, "TargetNotWhitelisted");

    // Whitelisted token but unwhitelisted recipient
    const badRecipientTransfer = usdc.interface.encodeFunctionData("transfer", [
      unwhitelistedRecipient.address,
      ethers.parseUnits("10", 6),
    ]);
    await expect(
      execAsOwner(
        ERC7579_MODES.SINGLE_DEFAULT,
        encodeSingleExecution(await usdc.getAddress(), 0n, badRecipientTransfer)
      )
    ).to.be.revertedWithCustomError(spendingHook, "RecipientNotWhitelisted");

    // Zero-amount approve revocation passes even for non-whitelisted spender & consumes 0 budget
    const revokeApprove = usdc.interface.encodeFunctionData("approve", [paymaster.address, 0n]);
    await execAsOwner(
      ERC7579_MODES.SINGLE_DEFAULT,
      encodeSingleExecution(await usdc.getAddress(), 0n, revokeApprove)
    );
  });

  it("enforces native ETH period limits and blocks delegatecall bypasses", async function () {
    const { whitelistedRecipient, spendingHook, usdc, execAsOwner } = await deployHookFixture();

    await execAsOwner(
      ERC7579_MODES.SINGLE_DEFAULT,
      encodeSingleExecution(whitelistedRecipient.address, ethers.parseEther("0.4"), "0x")
    );

    await expect(
      execAsOwner(
        ERC7579_MODES.SINGLE_DEFAULT,
        encodeSingleExecution(whitelistedRecipient.address, ethers.parseEther("0.2"), "0x")
      )
    ).to.be.revertedWithCustomError(spendingHook, "SpendingLimitExceeded");

    // Delegatecall is strictly blocked by SpendingLimitHook
    await expect(
      execAsOwner(
        ERC7579_MODES.DELEGATECALL_DEFAULT,
        ethers.solidityPacked(["address", "bytes"], [await usdc.getAddress(), "0x"])
      )
    ).to.be.revertedWithCustomError(spendingHook, "DelegateCallBlockedByHook");
  });

  it("catches indirect SuperchainTokenBridge outflows via postCheck balance delta verification", async function () {
    const { whitelistedRecipient, account, spendingHook, mockBridge, usdc, execAsOwner } =
      await deployHookFixture();

    // Bridge 800 USDC via SuperchainTokenBridge.sendERC20 (not an ERC-20 transfer() call,
    // burns tokens directly from account via crosschainBurn -> caught by postCheck!)
    const bridge800 = mockBridge.interface.encodeFunctionData("sendERC20", [
      await usdc.getAddress(),
      whitelistedRecipient.address,
      ethers.parseUnits("800", 6),
      10, // OP Mainnet destination
    ]);
    await execAsOwner(
      ERC7579_MODES.SINGLE_DEFAULT,
      encodeSingleExecution(await mockBridge.getAddress(), 0n, bridge800)
    );

    expect(
      await spendingHook.getRemainingAllowance(await account.getAddress(), await usdc.getAddress())
    ).to.equal(ethers.parseUnits("200", 6));

    // Bridging another 300 USDC exceeds remaining 200 USDC -> postCheck reverts the whole tx!
    const bridge300 = mockBridge.interface.encodeFunctionData("sendERC20", [
      await usdc.getAddress(),
      whitelistedRecipient.address,
      ethers.parseUnits("300", 6),
      10,
    ]);
    await expect(
      execAsOwner(
        ERC7579_MODES.SINGLE_DEFAULT,
        encodeSingleExecution(await mockBridge.getAddress(), 0n, bridge300)
      )
    ).to.be.revertedWithCustomError(spendingHook, "SpendingLimitExceeded");
  });
});
