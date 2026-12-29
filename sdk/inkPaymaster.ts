import { AbiCoder, Signer, concat, getBytes, solidityPacked } from "ethers";
import { getInkNetwork } from "./config/inkNetworks";

export interface PackedUserOperationStruct {
  sender: string;
  nonce: bigint;
  initCode: string;
  callData: string;
  accountGasLimits: string;
  preVerificationGas: bigint;
  gasFees: string;
  paymasterAndData: string;
  signature: string;
}

export const PAYMASTER_MODE = {
  SPONSORED: 0,
  ERC20_GAS: 1,
} as const;

/**
 * Packs two uint128 gas fields into a single ERC-4337 v0.7/v0.8 bytes32.
 */
export function packUint128Pair(high: bigint, low: bigint): string {
  return solidityPacked(["uint128", "uint128"], [high, low]);
}

/**
 * Builds `paymasterAndData` for InkPaymasterAdapter in Sponsored (Gasless) mode.
 */
export function encodeSponsoredPaymasterData(
  paymasterAddress: string,
  verificationGasLimit: bigint,
  postOpGasLimit: bigint,
  validUntil: number,
  validAfter: number,
  sponsorSignature: string
): string {
  const coder = AbiCoder.defaultAbiCoder();
  const customPayload = coder.encode(
    ["uint48", "uint48", "bytes"],
    [validUntil, validAfter, sponsorSignature]
  );
  return concat([
    solidityPacked(
      ["address", "uint128", "uint128", "uint8"],
      [paymasterAddress, verificationGasLimit, postOpGasLimit, PAYMASTER_MODE.SPONSORED]
    ),
    customPayload,
  ]);
}

/**
 * Builds `paymasterAndData` for InkPaymasterAdapter in ERC-20 Stablecoin Gas mode
 * (e.g., USDC, USD₮0, USDG on Ink L2).
 */
export function encodeERC20PaymasterData(
  paymasterAddress: string,
  verificationGasLimit: bigint,
  postOpGasLimit: bigint,
  gasTokenAddress: string
): string {
  const coder = AbiCoder.defaultAbiCoder();
  const customPayload = coder.encode(["address"], [gasTokenAddress]);
  return concat([
    solidityPacked(
      ["address", "uint128", "uint128", "uint8"],
      [paymasterAddress, verificationGasLimit, postOpGasLimit, PAYMASTER_MODE.ERC20_GAS]
    ),
    customPayload,
  ]);
}

/**
 * Signs an EIP-7702 authorization digest returned by `EIP7702DelegationHelper.computeAuthorizationDigest`.
 * Uses raw secp256k1 digest signing (NOT EIP-191 personal_sign) per EIP-7702 spec.
 */
export async function signEIP7702AuthorizationDigest(
  eoaSigningKey: { sign: (digest: Uint8Array) => { serialized: string } },
  authorizationDigest: string
): Promise<string> {
  return eoaSigningKey.sign(getBytes(authorizationDigest)).serialized;
}

/**
 * Helper to fetch canonical Ink L2 Paymaster & EIP-7702 endpoints for Mainnet (57073) or Sepolia (763373).
 */
export function getInkPaymasterContext(chainId: number) {
  const net = getInkNetwork(chainId);
  return {
    chainId: net.chainId,
    networkName: net.name,
    entryPointV07: net.entryPointV07,
    entryPointV08: net.entryPointV08,
    canonicalPaymaster: net.inkPublicPaymaster,
    simple7702Delegate: net.simple7702Delegate,
    supportedGasTokens: net.gasTokens,
  };
}

/**
 * Helper to sign an ERC-4337 Paymaster sponsor hash via EIP-191.
 */
export async function signPaymasterSponsorship(
  sponsorSigner: Signer,
  sponsorHash: string
): Promise<string> {
  return sponsorSigner.signMessage(getBytes(sponsorHash));
}
