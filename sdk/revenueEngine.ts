import { AbiCoder } from "ethers";

export interface SplitRecipientInput {
  recipient: string;
  shareBps: number; // Must sum to 10_000
}

export interface AccountDeFiConfigInput {
  operator: string;
  paused: boolean;
}

/**
 * Encodes `AgentDeFiExecutor.AccountDeFiConfig` for `installModule(MODULE_TYPE_EXECUTOR, ...)`.
 */
export function encodeDeFiExecutorInitData(config: AccountDeFiConfigInput): string {
  const coder = AbiCoder.defaultAbiCoder();
  return coder.encode(["tuple(address operator, bool paused)"], [config]);
}

/**
 * Validates that revenue split shares sum to exactly 10,000 bps (100%).
 */
export function validateRevenueSplits(splits: SplitRecipientInput[]): void {
  if (splits.length === 0 || splits.length > 10) {
    throw new Error("Revenue splits must contain between 1 and 10 recipients.");
  }
  const total = splits.reduce((acc, s) => acc + s.shareBps, 0);
  if (total !== 10_000) {
    throw new Error(`Revenue split shares must sum to 10000 bps, got ${total}.`);
  }
}

/**
 * Previews protocol fee and net amount for a given gross amount and feeBps.
 */
export function calculateProtocolFee(amount: bigint, feeBps: number): { fee: bigint; net: bigint } {
  const fee = (amount * BigInt(feeBps)) / 10_000n;
  return { fee, net: amount - fee };
}
