// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import { Execution } from "../interfaces/IERC7579Account.sol";

/// @notice ERC-7579 Execution calldata encoding & decoding helpers
library ExecutionLib {
    error InvalidSingleExecutionCalldata();
    error InvalidDelegateCalldata();

    function encodeSingle(
        address target,
        uint256 value,
        bytes memory callData
    ) internal pure returns (bytes memory) {
        return abi.encodePacked(target, value, callData);
    }

    function decodeSingle(
        bytes calldata executionCalldata
    ) internal pure returns (address target, uint256 value, bytes calldata callData) {
        if (executionCalldata.length < 52) revert InvalidSingleExecutionCalldata();
        target = address(bytes20(executionCalldata[0:20]));
        value = uint256(bytes32(executionCalldata[20:52]));
        callData = executionCalldata[52:];
    }

    function encodeBatch(Execution[] memory executions) internal pure returns (bytes memory) {
        return abi.encode(executions);
    }

    function decodeBatch(
        bytes calldata executionCalldata
    ) internal pure returns (Execution[] memory executions) {
        executions = abi.decode(executionCalldata, (Execution[]));
    }

    function encodeDelegate(
        address delegate,
        bytes memory callData
    ) internal pure returns (bytes memory) {
        return abi.encodePacked(delegate, callData);
    }

    function decodeDelegate(
        bytes calldata executionCalldata
    ) internal pure returns (address delegate, bytes calldata callData) {
        if (executionCalldata.length < 20) revert InvalidDelegateCalldata();
        delegate = address(bytes20(executionCalldata[0:20]));
        callData = executionCalldata[20:];
    }
}
