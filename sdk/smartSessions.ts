import { AbiCoder, Signer, concat, getBytes, keccak256, solidityPacked } from "ethers";
import { ERC20_SELECTORS } from "./config/inkNetworks";

export interface ActionRuleInput {
  target: string;
  selector: string; // bytes4 (e.g. 0xa9059cbb or 0x095ea7b3)
  maxUses: number | bigint;
  valueLimit: bigint;
}

export interface SmartSessionConfigInput {
  sessionKey: string;
  salt: string; // bytes32
  maxTotalUses: number | bigint;
  validAfter: number;
  validUntil: number; // mandatory hard expiry (Unix timestamp)
  actions: ActionRuleInput[];
}

export interface TokenAgentSessionParams {
  sessionKey: string;
  salt: string;
  targetToken: string;
  maxTotalUses: number | bigint;
  maxTransferUses: number | bigint;
  maxApproveUses: number | bigint;
  validAfter: number;
  validUntil: number;
}

/**
 * Builds a SmartSession configuration scoped to ERC-20 `transfer` (0xa9059cbb)
 * and `approve` (0x095ea7b3) on a specific target token with usage limits and hard expiry.
 */
export function buildTokenAgentSessionConfig(params: TokenAgentSessionParams): SmartSessionConfigInput {
  if (params.validUntil <= params.validAfter || params.validUntil <= 0) {
    throw new Error("SmartSession requires a valid non-zero hard expiry (validUntil > validAfter).");
  }
  if (BigInt(params.maxTotalUses) <= 0n) {
    throw new Error("SmartSession maxTotalUses must be > 0.");
  }

  return {
    sessionKey: params.sessionKey,
    salt: params.salt,
    maxTotalUses: params.maxTotalUses,
    validAfter: params.validAfter,
    validUntil: params.validUntil,
    actions: [
      {
        target: params.targetToken,
        selector: ERC20_SELECTORS.TRANSFER,
        maxUses: params.maxTransferUses,
        valueLimit: 0n,
      },
      {
        target: params.targetToken,
        selector: ERC20_SELECTORS.APPROVE,
        maxUses: params.maxApproveUses,
        valueLimit: 0n,
      },
    ],
  };
}

/**
 * Encodes `SessionConfig[]` for `SmartSessionsValidator.onInstall(bytes)`.
 */
export function encodeSmartSessionsInitData(sessions: SmartSessionConfigInput[]): string {
  const coder = AbiCoder.defaultAbiCoder();
  return coder.encode(
    [
      "tuple(address sessionKey, bytes32 salt, uint64 maxTotalUses, uint48 validAfter, uint48 validUntil, tuple(address target, bytes4 selector, uint64 maxUses, uint256 valueLimit)[] actions)[]",
    ],
    [sessions]
  );
}

/**
 * Deterministically computes `permissionId` matching `SmartSessionsValidator.computePermissionId`.
 */
export function computePermissionId(
  chainId: bigint | number,
  validatorAddress: string,
  accountAddress: string,
  sessionKey: string,
  salt: string
): string {
  const coder = AbiCoder.defaultAbiCoder();
  return keccak256(
    coder.encode(
      ["uint256", "address", "address", "address", "bytes32"],
      [BigInt(chainId), validatorAddress, accountAddress, sessionKey, salt]
    )
  );
}

/**
 * Encodes the ERC-4337 `nonceKey` (uint192) routing `validateUserOp` to `validatorAddress`.
 * AgentFlowAccount reads `address(uint160(userOp.nonce >> 96))`.
 * Since `nonce = (uint192(key) << 64) | uint64(seq)`, placing `validatorAddress` in the upper 160 bits
 * of `key` means `key = BigInt(validatorAddress) << 32n | BigInt(channelId)`.
 */
export function buildValidatorNonceKey(validatorAddress: string, channelId: number = 0): bigint {
  return (BigInt(validatorAddress) << 32n) | BigInt(channelId & 0xffffffff);
}

/**
 * Signs a `userOpHash` using the ephemeral session key and packs it as:
 * `bytes32 permissionId || bytes65 ecdsaSignature` (97 bytes).
 */
export async function signSmartSessionUserOp(
  sessionSigner: Signer,
  permissionId: string,
  userOpHash: string
): Promise<string> {
  const rawSig = await sessionSigner.signMessage(getBytes(userOpHash));
  return concat([permissionId, rawSig]);
}

/**
 * Encodes ERC-7579 single execution calldata: `abi.encodePacked(target, value, callData)`.
 */
export function encodeSingleExecution(target: string, value: bigint, callData: string): string {
  return solidityPacked(["address", "uint256", "bytes"], [target, value, callData]);
}

/**
 * Encodes ERC-7579 batch execution calldata: `abi.encode(Execution[])`.
 */
export function encodeBatchExecution(
  executions: { target: string; value: bigint; callData: string }[]
): string {
  const coder = AbiCoder.defaultAbiCoder();
  return coder.encode(["tuple(address target, uint256 value, bytes callData)[]"], [executions]);
}
