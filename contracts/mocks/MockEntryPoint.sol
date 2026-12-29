// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {
    IAccount,
    IEntryPoint,
    IPaymaster,
    PackedUserOperation,
    ValidationDataLib
} from "../interfaces/IERC4337.sol";

/// @title MockEntryPoint
/// @notice Minimal ERC-4337 v0.7/v0.8 EntryPoint simulator for local Hardhat testing of
///         AgentFlowAccount, SmartSessionsValidator, SpendingLimitHook, and InkPaymasterAdapter.
contract MockEntryPoint is IEntryPoint {
    mapping(address => uint256) private _deposits;
    mapping(address => mapping(uint192 => uint256)) private _nonces;

    error FailedOp(uint256 opIndex, string reason);

    event UserOperationEvent(
        bytes32 indexed userOpHash,
        address indexed sender,
        address indexed paymaster,
        uint256 nonce,
        bool success,
        uint256 actualGasCost
    );

    function getNonce(address sender, uint192 key) external view override returns (uint256) {
        return (uint256(key) << 64) | _nonces[sender][key];
    }

    function depositTo(address account) external payable override {
        _deposits[account] += msg.value;
    }

    function balanceOf(address account) external view override returns (uint256) {
        return _deposits[account];
    }

    function withdrawTo(address payable withdrawAddress, uint256 withdrawAmount) external override {
        require(_deposits[msg.sender] >= withdrawAmount, "MockEntryPoint: insufficient deposit");
        _deposits[msg.sender] -= withdrawAmount;
        (bool ok, ) = withdrawAddress.call{ value: withdrawAmount }("");
        require(ok, "MockEntryPoint: withdraw failed");
    }

    function getUserOpHash(PackedUserOperation calldata userOp) public view override returns (bytes32) {
        bytes32 packedHash = keccak256(
            abi.encode(
                userOp.sender,
                userOp.nonce,
                keccak256(userOp.initCode),
                keccak256(userOp.callData),
                userOp.accountGasLimits,
                userOp.preVerificationGas,
                userOp.gasFees,
                keccak256(userOp.paymasterAndData)
            )
        );
        return keccak256(abi.encode(packedHash, address(this), block.chainid));
    }

    function handleOps(PackedUserOperation[] calldata ops, address payable beneficiary) external override {
        uint256 collectedFees = 0;

        for (uint256 i = 0; i < ops.length; ++i) {
            PackedUserOperation calldata op = ops[i];
            uint256 preGas = gasleft();

            // 1. Validate & increment nonce
            uint192 key = uint192(op.nonce >> 64);
            uint64 seq = uint64(op.nonce);
            if (_nonces[op.sender][key] != seq) {
                revert FailedOp(i, "AA25 invalid account nonce");
            }
            _nonces[op.sender][key] = uint256(seq) + 1;

            bytes32 userOpHash = getUserOpHash(op);
            uint256 maxCost = _estimateMaxCost(op);

            address paymaster = address(0);
            bytes memory pmContext;

            // 2. Validate account
            uint256 missingFunds = 0;
            if (op.paymasterAndData.length == 0) {
                uint256 dep = _deposits[op.sender];
                if (dep < maxCost) {
                    missingFunds = maxCost - dep;
                }
            }

            uint256 accountValidation = IAccount(op.sender).validateUserOp(op, userOpHash, missingFunds);
            _checkValidationData(i, accountValidation, "AA24 signature error", "AA22 expired or not due");

            // 3. Validate Paymaster if specified
            if (op.paymasterAndData.length >= 20) {
                paymaster = address(bytes20(op.paymasterAndData[0:20]));
                if (_deposits[paymaster] < maxCost) {
                    revert FailedOp(i, "AA31 paymaster deposit too low");
                }
                uint256 pmValidation;
                (pmContext, pmValidation) = IPaymaster(paymaster).validatePaymasterUserOp(op, userOpHash, maxCost);
                _checkValidationData(i, pmValidation, "AA34 signature error", "AA32 paymaster expired or not due");
            }

            // 4. Execute op.callData on sender
            (bool ok, bytes memory ret) = op.sender.call(op.callData);
            if (!ok) {
                // Bubble revert if no paymaster postOp, or pass opReverted to paymaster
                if (paymaster == address(0)) {
                    assembly {
                        revert(add(ret, 0x20), mload(ret))
                    }
                }
            }

            uint256 gasUsed = preGas - gasleft() + op.preVerificationGas;
            uint256 gasPrice = tx.gasprice > 0 ? tx.gasprice : 1 gwei;
            uint256 actualGasCost = gasUsed * gasPrice;
            if (actualGasCost > maxCost) {
                actualGasCost = maxCost;
            }

            // 5. Paymaster postOp & settlement
            if (paymaster != address(0)) {
                IPaymaster.PostOpMode mode = ok
                    ? IPaymaster.PostOpMode.opSucceeded
                    : IPaymaster.PostOpMode.opReverted;
                IPaymaster(paymaster).postOp(mode, pmContext, actualGasCost, gasPrice);
                _deposits[paymaster] -= actualGasCost;
            } else if (_deposits[op.sender] >= actualGasCost) {
                _deposits[op.sender] -= actualGasCost;
            }
            collectedFees += actualGasCost;

            emit UserOperationEvent(userOpHash, op.sender, paymaster, op.nonce, ok, actualGasCost);
        }

        if (collectedFees > 0 && address(this).balance >= collectedFees && beneficiary != address(0)) {
            (bool paid, ) = beneficiary.call{ value: collectedFees }("");
            (paid);
        }
    }

    function _checkValidationData(
        uint256 opIndex,
        uint256 validationData,
        string memory sigErr,
        string memory timeErr
    ) private view {
        (address aggregator, uint48 validUntil, uint48 validAfter) = ValidationDataLib.unpackValidationData(
            validationData
        );
        if (aggregator != address(0)) {
            revert FailedOp(opIndex, sigErr);
        }
        if (block.timestamp > validUntil || block.timestamp < validAfter) {
            revert FailedOp(opIndex, timeErr);
        }
    }

    function _estimateMaxCost(PackedUserOperation calldata op) private pure returns (uint256) {
        uint256 verificationGas = uint128(uint256(op.accountGasLimits) >> 128);
        uint256 callGas = uint128(uint256(op.accountGasLimits));
        uint256 maxFeePerGas = uint128(uint256(op.gasFees));
        if (maxFeePerGas == 0) {
            maxFeePerGas = 1 gwei;
        }
        return (verificationGas + callGas + op.preVerificationGas) * maxFeePerGas;
    }

    receive() external payable {
        _deposits[msg.sender] += msg.value;
    }
}
