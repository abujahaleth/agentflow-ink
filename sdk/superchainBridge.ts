import { Interface } from "ethers";
import { INK_PREDEPLOYS } from "./config/inkNetworks";
import { encodeSingleExecution } from "./smartSessions";

const SUPERCHAIN_BRIDGE_ABI = [
  "function sendERC20(address _token, address _to, uint256 _amount, uint256 _chainId) external returns (bytes32 msgHash_)",
  "function relayERC20(address _token, address _from, address _to, uint256 _amount) external",
];

const bridgeInterface = new Interface(SUPERCHAIN_BRIDGE_ABI);

export interface SuperchainBridgeTransferParams {
  token: string;
  recipient: string;
  amount: bigint;
  destinationChainId: number | bigint;
  bridgeAddress?: string;
}

/**
 * Encodes `ISuperchainTokenBridge.sendERC20(...)` calldata for OP Stack SuperchainERC20 transfers
 * from Ink Mainnet (57073) or Ink Sepolia (763373) to another Superchain L2.
 */
export function encodeSuperchainSendERC20(params: SuperchainBridgeTransferParams): string {
  return bridgeInterface.encodeFunctionData("sendERC20", [
    params.token,
    params.recipient,
    params.amount,
    BigInt(params.destinationChainId),
  ]);
}

/**
 * Builds ERC-7579 single-execution calldata targeting the canonical SuperchainTokenBridge
 * predeploy (`0x4200000000000000000000000000000000000028`).
 */
export function buildSuperchainBridgeExecution(params: SuperchainBridgeTransferParams): string {
  const bridge = params.bridgeAddress ?? INK_PREDEPLOYS.SUPERCHAIN_TOKEN_BRIDGE;
  const callData = encodeSuperchainSendERC20(params);
  return encodeSingleExecution(bridge, 0n, callData);
}
